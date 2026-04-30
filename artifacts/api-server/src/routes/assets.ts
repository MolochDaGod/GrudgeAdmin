/**
 * Asset bridge routes — unified API for Replit App Storage (GCS) + Cloudflare R2,
 * cataloged in Cloudflare D1.
 *
 * Mounted under /api by the parent router, so all paths below are relative.
 *
 * Status:
 *   GET    /assets/bridge/status              – health + which stores are reachable
 *   POST   /assets/bridge/ensure-catalog      – retry D1 schema bootstrap (idempotent)
 *
 * Listings (read-through to the storage backends, no D1 needed):
 *   GET    /assets/storage/r2?bucket=&prefix= – paginated R2 listing
 *   GET    /assets/storage/gcs?prefix=        – Replit App Storage listing
 *   GET    /assets/storage/r2/buckets         – which R2 buckets the bridge knows
 *
 * Catalog (D1-backed; degrades gracefully when D1 is unreachable):
 *   GET    /assets                            – list/search catalog rows
 *   GET    /assets/:id                        – fetch one row + presigned R2 GET
 *   POST   /assets/upload                     – mint presigned R2 PUT URL
 *   POST   /assets/upload/complete            – finalize catalog row after PUT
 *   PUT    /assets/:id/tags                   – add/remove tags
 *   DELETE /assets/:id?from=both|gcs|r2       – delete from store(s) + catalog
 *
 * Bridge ops:
 *   POST   /assets/bridge/diff                – diff GCS vs R2 under prefix
 *   POST   /assets/bridge/sync                – mirror GCS → R2 (with optional dryRun)
 */

import { Router } from 'express';
import { z } from 'zod';
import { R2 } from '../lib/r2Storage';
import {
  ensureCatalog,
  catalogState,
  catalogUpsert,
  catalogTag,
  catalogList,
  catalogGet,
  catalogDelete,
  diff,
  mirrorGcsToR2,
  listGcs,
  listR2,
} from '../lib/assetBridge';
import { assetIdFromPath } from '../lib/assetCatalogSchema';
import { ObjectStorageService, ObjectNotFoundError } from '../lib/objectStorage';
import { requireAdmin } from '../lib/adminAuth';

const router: Router = Router();

// ── helpers ──────────────────────────────────────────────────────────────────
function bad(res: import('express').Response, msg: string, status = 400) {
  res.status(status).json({ error: msg });
}

// ── status / catalog control ─────────────────────────────────────────────────

router.get('/assets/bridge/status', async (req, res) => {
  const cat = catalogState();
  // Probe R2 by listing 1 key — cheap.
  let r2 = { ok: false, error: '' };
  try {
    await R2.list(R2.buckets.assets(), undefined, { maxKeys: 1 });
    r2 = { ok: true, error: '' };
  } catch (e) {
    r2 = { ok: false, error: (e as Error).message };
  }
  // GCS probe via a tiny list
  let gcs = { ok: false, error: '' };
  try {
    await listGcs(undefined, 1);
    gcs = { ok: true, error: '' };
  } catch (e) {
    gcs = { ok: false, error: (e as Error).message };
  }

  res.json({
    catalog: cat,
    r2: {
      ...r2,
      buckets: {
        assets:      tryEnv(() => R2.buckets.assets()),
        objectstore: tryEnv(() => R2.buckets.objectstore()),
      },
      publicUrl: process.env.OBJECT_STORAGE_PUBLIC_URL || process.env.OBJECT_STORAGE_PUBLIC_R2_URL || null,
    },
    gcs: {
      ...gcs,
      bucket: process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID ?? null,
    },
  });
});

router.post('/assets/bridge/ensure-catalog', requireAdmin, async (req, res) => {
  const state = await ensureCatalog(req.log);
  res.json(state);
});

// ── raw storage listings (don't require D1) ──────────────────────────────────

router.get('/assets/storage/r2/buckets', (_req, res) => {
  res.json({
    buckets: {
      assets:      tryEnv(() => R2.buckets.assets()),
      objectstore: tryEnv(() => R2.buckets.objectstore()),
    },
  });
});

const r2ListQuery = z.object({
  bucket: z.enum(['assets', 'objectstore']).optional().default('assets'),
  prefix: z.string().optional(),
  cursor: z.string().optional(),
  limit:  z.coerce.number().int().min(1).max(1000).optional().default(100),
});

router.get('/assets/storage/r2', async (req, res) => {
  const parsed = r2ListQuery.safeParse(req.query);
  if (!parsed.success) return bad(res, parsed.error.message);
  const { bucket, prefix, cursor, limit } = parsed.data;
  const bname = bucket === 'objectstore' ? R2.buckets.objectstore() : R2.buckets.assets();
  try {
    const page = await R2.list(bname, prefix, { maxKeys: limit, continuationToken: cursor });
    res.json({
      bucket: bname,
      prefix: prefix ?? null,
      entries: page.entries.map(e => ({
        ...e,
        url: R2.publicUrlFor(e.key),
      })),
      nextCursor:  page.nextToken ?? null,
      isTruncated: page.isTruncated,
    });
  } catch (e) {
    req.log.error({ err: e, bucket: bname }, '[assets] r2 list failed');
    bad(res, (e as Error).message, 502);
  }
});

const gcsListQuery = z.object({
  prefix: z.string().optional(),
  limit:  z.coerce.number().int().min(1).max(1000).optional().default(100),
});

router.get('/assets/storage/gcs', async (req, res) => {
  const parsed = gcsListQuery.safeParse(req.query);
  if (!parsed.success) return bad(res, parsed.error.message);
  try {
    const entries = await listGcs(parsed.data.prefix, parsed.data.limit);
    res.json({
      bucket: process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID ?? null,
      prefix: parsed.data.prefix ?? null,
      entries,
    });
  } catch (e) {
    req.log.error({ err: e }, '[assets] gcs list failed');
    bad(res, (e as Error).message, 502);
  }
});

// ── catalog (D1) ─────────────────────────────────────────────────────────────

const listQuery = z.object({
  source: z.enum(['gcs', 'r2', 'both']).optional(),
  tag:    z.string().optional(),
  q:      z.string().optional(),
  limit:  z.coerce.number().int().min(1).max(500).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

router.get('/assets', async (req, res) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) return bad(res, parsed.error.message);
  if (!catalogState().available) {
    return res.status(503).json({ error: 'catalog unavailable', reason: catalogState().reason });
  }
  try {
    const out = await catalogList(parsed.data);
    res.json(out);
  } catch (e) {
    req.log.error({ err: e }, '[assets] catalog list failed');
    bad(res, (e as Error).message, 500);
  }
});

router.get('/assets/:id', async (req, res) => {
  if (!catalogState().available) {
    return res.status(503).json({ error: 'catalog unavailable', reason: catalogState().reason });
  }
  try {
    const row = await catalogGet(req.params.id);
    if (!row) return bad(res, 'not found', 404);
    let presignedGet: string | null = null;
    if (row.r2_bucket && row.r2_key) {
      presignedGet = await R2.presignGet(row.r2_bucket, row.r2_key, 300);
    }
    res.json({ ...row, presignedGet });
  } catch (e) {
    req.log.error({ err: e }, '[assets] catalog get failed');
    bad(res, (e as Error).message, 500);
  }
});

const uploadBody = z.object({
  key:         z.string().min(1).max(1024),
  contentType: z.string().min(1).max(200).optional(),
  bucket:      z.enum(['assets', 'objectstore']).optional().default('assets'),
  ttlSeconds:  z.number().int().min(60).max(3600).optional().default(600),
});

router.post('/assets/upload', requireAdmin, async (req, res) => {
  const parsed = uploadBody.safeParse(req.body);
  if (!parsed.success) return bad(res, parsed.error.message);
  const { key, contentType, bucket, ttlSeconds } = parsed.data;
  const bname = bucket === 'objectstore' ? R2.buckets.objectstore() : R2.buckets.assets();
  try {
    const url = await R2.presignPut(bname, key, contentType, ttlSeconds);
    const id  = assetIdFromPath(key);
    // Pre-create the catalog row so /upload/complete is an UPDATE, not insert.
    if (catalogState().available) {
      await catalogUpsert({
        path:        key,
        r2Bucket:    bname,
        r2Key:       key,
        contentType: contentType ?? null,
        publicUrl:   R2.publicUrlFor(key),
      });
    }
    res.json({
      id,
      key,
      bucket: bname,
      url,
      expiresIn: ttlSeconds,
      headers:   contentType ? { 'Content-Type': contentType } : {},
      catalog:   catalogState().available ? 'ready' : 'unavailable',
    });
  } catch (e) {
    req.log.error({ err: e }, '[assets] presign put failed');
    bad(res, (e as Error).message, 500);
  }
});

const completeBody = z.object({
  id:     z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  tags:   z.array(z.string().min(1).max(64)).max(64).optional(),
});

router.post('/assets/upload/complete', requireAdmin, async (req, res) => {
  const parsed = completeBody.safeParse(req.body);
  if (!parsed.success) return bad(res, parsed.error.message);
  if (!catalogState().available) {
    return res.status(503).json({ error: 'catalog unavailable', reason: catalogState().reason });
  }
  try {
    const row = await catalogGet(parsed.data.id);
    if (!row || !row.r2_bucket || !row.r2_key) return bad(res, 'no R2 placement for this id', 404);
    const head = await R2.head(row.r2_bucket, row.r2_key);
    if (!head) return bad(res, 'object not found in R2 (was the PUT actually done?)', 404);
    await catalogUpsert({
      path:        row.path,
      r2Bucket:    row.r2_bucket,
      r2Key:       row.r2_key,
      contentType: head.contentType,
      sizeBytes:   head.size,
      sha256:      parsed.data.sha256 ?? row.sha256 ?? null,
      publicUrl:   R2.publicUrlFor(row.r2_key),
    });
    if (parsed.data.tags?.length) await catalogTag(parsed.data.id, parsed.data.tags);
    const updated = await catalogGet(parsed.data.id);
    res.json(updated);
  } catch (e) {
    req.log.error({ err: e }, '[assets] upload complete failed');
    bad(res, (e as Error).message, 500);
  }
});

const tagsBody = z.object({
  add:    z.array(z.string().min(1).max(64)).max(64).optional(),
  remove: z.array(z.string().min(1).max(64)).max(64).optional(),
});

router.put('/assets/:id/tags', requireAdmin, async (req, res) => {
  const parsed = tagsBody.safeParse(req.body);
  if (!parsed.success) return bad(res, parsed.error.message);
  if (!catalogState().available) {
    return res.status(503).json({ error: 'catalog unavailable', reason: catalogState().reason });
  }
  try {
    const id = String(req.params.id);
    await catalogTag(id, parsed.data.add ?? [], parsed.data.remove ?? []);
    const row = await catalogGet(id);
    res.json(row);
  } catch (e) {
    req.log.error({ err: e }, '[assets] tag update failed');
    bad(res, (e as Error).message, 500);
  }
});

const deleteQuery = z.object({
  from: z.enum(['both', 'gcs', 'r2']).optional().default('both'),
});

router.delete('/assets/:id', requireAdmin, async (req, res) => {
  const parsed = deleteQuery.safeParse(req.query);
  if (!parsed.success) return bad(res, parsed.error.message);
  if (!catalogState().available) {
    return res.status(503).json({ error: 'catalog unavailable', reason: catalogState().reason });
  }
  try {
    const id = String(req.params.id);
    const row = await catalogGet(id);
    if (!row) return bad(res, 'not found', 404);
    const from = parsed.data.from;
    if ((from === 'r2' || from === 'both') && row.r2_bucket && row.r2_key) {
      await R2.delete(row.r2_bucket, row.r2_key);
    }
    if (from === 'both') await catalogDelete(row.id);
    res.json({ ok: true, deletedFrom: from });
  } catch (e) {
    req.log.error({ err: e }, '[assets] delete failed');
    bad(res, (e as Error).message, 500);
  }
});

// ── bridge ops ───────────────────────────────────────────────────────────────

const diffBody = z.object({
  prefix:   z.string().optional(),
  r2Bucket: z.enum(['assets', 'objectstore']).optional().default('objectstore'),
});

router.post('/assets/bridge/diff', requireAdmin, async (req, res) => {
  const parsed = diffBody.safeParse(req.body);
  if (!parsed.success) return bad(res, parsed.error.message);
  const bname = parsed.data.r2Bucket === 'assets' ? R2.buckets.assets() : R2.buckets.objectstore();
  try {
    const out = await diff(parsed.data.prefix, bname);
    res.json({ r2Bucket: bname, prefix: parsed.data.prefix ?? null, ...out });
  } catch (e) {
    req.log.error({ err: e }, '[assets] diff failed');
    bad(res, (e as Error).message, 502);
  }
});

const syncBody = z.object({
  prefix:        z.string().optional(),
  r2Bucket:      z.enum(['assets', 'objectstore']).optional().default('objectstore'),
  maxObjects:    z.number().int().min(1).max(2000).optional().default(200),
  skipIfPresent: z.boolean().optional().default(true),
  dryRun:        z.boolean().optional().default(false),
});

router.post('/assets/bridge/sync', requireAdmin, async (req, res) => {
  const parsed = syncBody.safeParse(req.body);
  if (!parsed.success) return bad(res, parsed.error.message);
  const bname = parsed.data.r2Bucket === 'assets' ? R2.buckets.assets() : R2.buckets.objectstore();

  if (parsed.data.dryRun) {
    try {
      const d = await diff(parsed.data.prefix, bname);
      res.json({ dryRun: true, r2Bucket: bname, prefix: parsed.data.prefix ?? null, ...d });
    } catch (e) {
      req.log.error({ err: e }, '[assets] dry-run diff failed');
      bad(res, (e as Error).message, 502);
    }
    return;
  }
  try {
    const result = await mirrorGcsToR2({
      prefix:        parsed.data.prefix,
      r2Bucket:      bname,
      maxObjects:    parsed.data.maxObjects,
      skipIfPresent: parsed.data.skipIfPresent,
    });
    res.json({ r2Bucket: bname, ...result });
  } catch (e) {
    req.log.error({ err: e }, '[assets] sync failed');
    bad(res, (e as Error).message, 502);
  }
});

function tryEnv<T>(fn: () => T): T | null {
  try { return fn(); } catch { return null; }
}

// ── public-objects serving (immutable game assets) ───────────────────────────
//
// Lazy-fetches a public asset from the GCS bucket via PUBLIC_OBJECT_SEARCH_PATHS.
// Used by the game client to stream VFX/bullet GLBs on demand without bundling.
// Path is wildcard-captured everything after `/assets/public/`.

const _publicStore = new ObjectStorageService();

router.get(/^\/assets\/public\/(.+)$/, async (req, res) => {
  const filePath = (req.params as unknown as Record<string, string>)[0] ?? '';
  // Reject empty paths, parent-traversal segments, leading slash, NUL bytes,
  // and backslash variants (defensive — express normalises but be explicit).
  if (
    !filePath ||
    filePath.startsWith('/') ||
    filePath.includes('\0') ||
    filePath.includes('\\') ||
    filePath.split('/').some((seg) => seg === '..' || seg === '')
  ) {
    return bad(res, 'invalid path', 400);
  }

  let file;
  try {
    file = await _publicStore.searchPublicObject(filePath);
  } catch (e) {
    req.log.error({ err: e, filePath }, '[assets] public-objects lookup failed');
    return bad(res, 'lookup failed', 502);
  }
  if (!file) return bad(res, 'not found', 404);

  let ct = 'application/octet-stream';
  let size: string | null = null;
  try {
    const [metadata] = await file.getMetadata();
    ct = (metadata.contentType as string) || ct;
    if (metadata.size) size = String(metadata.size);
  } catch (e) {
    req.log.warn({ err: e, filePath }, '[assets] metadata fetch failed; serving without it');
  }

  res.setHeader('Content-Type', ct);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  if (size) res.setHeader('Content-Length', size);

  // Plain pipe with explicit error handlers. We deliberately AVOID
  // stream/promises pipeline() here — the @google-cloud/storage SDK builds
  // its read stream lazily (Duplexify) so destroying it before the inner
  // request fires triggers ERR_STREAM_UNABLE_TO_PIPE on client-abort.
  // pipe() with `{ end: true }` already propagates close upward correctly.
  const source = file.createReadStream();

  source.on('error', (err) => {
    if (!res.headersSent) {
      if (err instanceof ObjectNotFoundError) return bad(res, 'not found', 404);
      return bad(res, 'serve failed', 502);
    }
    req.log.error({ err, filePath }, '[assets] public-objects stream errored mid-flight');
    if (!res.writableEnded) res.destroy();
  });

  res.on('error', (err) => {
    req.log.warn({ err, filePath }, '[assets] response stream errored');
  });

  source.pipe(res);
});

export default router;
