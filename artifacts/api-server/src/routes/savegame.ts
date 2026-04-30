/**
 * Savegame routes — read/write Grudge Nexus cloud saves via Object Storage.
 *
 * Endpoints (all under /api, relative paths below):
 *   POST /savegame/:sessionId   — upsert save JSON
 *   GET  /savegame/:sessionId   — load save JSON
 *   DELETE /savegame/:sessionId — wipe a save slot
 *
 * Session IDs are UUID v4 strings generated client-side and stored in
 * localStorage. No authentication required — the session ID IS the key.
 *
 * Storage layout (inside the configured GCS bucket):
 *   grudge-nexus/saves/<sessionId>.json
 */

import { Router } from 'express';
import { Storage } from '@google-cloud/storage';

const REPLIT_SIDECAR = 'http://127.0.0.1:1106';
const SAVE_PREFIX    = 'grudge-nexus/saves';
const MAX_SAVE_BYTES = 256 * 1024; // 256 KB sanity guard

// ─── GCS client (Replit sidecar auth — same pattern as objectStorage.ts) ─────

const gcs = new Storage({
  credentials: {
    audience:            'replit',
    subject_token_type:  'access_token',
    token_url:           `${REPLIT_SIDECAR}/token`,
    type:                'external_account',
    credential_source: {
      url: `${REPLIT_SIDECAR}/credential`,
      format: { type: 'json', subject_token_field_name: 'access_token' },
    },
    universe_domain: 'googleapis.com',
  } as any,
  projectId: '',
});

function getBucket() {
  const id = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
  if (!id) throw new Error('DEFAULT_OBJECT_STORAGE_BUCKET_ID not set');
  return gcs.bucket(id);
}

function safeSessionId(raw: string): string | null {
  // Legacy random UUIDs: lowercase hex + dashes, 8-40 chars.
  if (/^[0-9a-f-]{8,40}$/.test(raw)) return raw;
  // Identity-derived "grudge-ids": `puter_<uuid>` or `guest_<uuid>`.
  // Underscore separator (not colon) so the value is safe in URL paths
  // and GCS object names without any encoding gymnastics.
  if (/^(puter|guest)_[0-9a-f-]{8,40}$/.test(raw)) return raw;
  // Character-scoped grudge-ids: `<grudgeId>__<characterUuid>`. The character
  // id is a Postgres-issued UUID v4 with dashes, so we accept a strict UUID
  // tail. Used by SaveGameService when the player has picked an active
  // character — gives each character its own cloud save namespace.
  if (
    /^(puter|guest)_[0-9a-f-]{8,40}__[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      raw,
    )
  ) {
    return raw;
  }
  return null;
}

// ─── Router ───────────────────────────────────────────────────────────────────

const savegameRouter = Router();

/** POST /api/savegame/:sessionId — upsert cloud save */
savegameRouter.post('/savegame/:sessionId', async (req, res) => {
  const sid = safeSessionId(req.params.sessionId);
  if (!sid) { res.status(400).json({ error: 'invalid session id' }); return; }

  let body: string;
  try {
    body = JSON.stringify(req.body);
  } catch {
    res.status(400).json({ error: 'invalid JSON body' }); return;
  }

  if (Buffer.byteLength(body) > MAX_SAVE_BYTES) {
    res.status(413).json({ error: 'save too large' }); return;
  }

  try {
    const file = getBucket().file(`${SAVE_PREFIX}/${sid}.json`);
    await file.save(body, { contentType: 'application/json', resumable: false });
    res.status(200).json({ ok: true, savedAt: new Date().toISOString() });
  } catch (err) {
    req.log?.error(err, 'savegame write failed');
    res.status(500).json({ error: 'storage write failed' });
  }
});

/** GET /api/savegame/:sessionId — load cloud save */
savegameRouter.get('/savegame/:sessionId', async (req, res) => {
  const sid = safeSessionId(req.params.sessionId);
  if (!sid) { res.status(400).json({ error: 'invalid session id' }); return; }

  try {
    const file        = getBucket().file(`${SAVE_PREFIX}/${sid}.json`);
    const [exists]    = await file.exists();
    if (!exists) { res.status(404).json({ error: 'no save found' }); return; }

    const [contents]  = await file.download();
    const data        = JSON.parse(contents.toString('utf8'));
    res.status(200).json(data);
  } catch (err) {
    req.log?.error(err, 'savegame read failed');
    res.status(500).json({ error: 'storage read failed' });
  }
});

/** DELETE /api/savegame/:sessionId — wipe a save slot */
savegameRouter.delete('/savegame/:sessionId', async (req, res) => {
  const sid = safeSessionId(req.params.sessionId);
  if (!sid) { res.status(400).json({ error: 'invalid session id' }); return; }

  try {
    const file     = getBucket().file(`${SAVE_PREFIX}/${sid}.json`);
    const [exists] = await file.exists();
    if (exists) await file.delete();
    res.status(200).json({ ok: true });
  } catch (err) {
    req.log?.error(err, 'savegame delete failed');
    res.status(500).json({ error: 'storage delete failed' });
  }
});

export default savegameRouter;
