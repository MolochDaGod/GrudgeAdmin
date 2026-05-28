/**
 * Admin dashboard endpoint — multi-game admin shell.
 *
 *   GET /api/admin/dashboard      (admin) — counts + D1 health for the front page
 *
 * Returns a single payload with the minimum slice the dashboard needs so the
 * front page can render without N round-trips.
 */
import { Router } from "express";
import { db, accountsTable, charactersTable, prefabsTable } from "@workspace/db";
import { sql, ilike, or, inArray, asc, desc } from "drizzle-orm";
import { z } from "zod";
import { requireAdmin } from "../lib/adminAuth.js";
import { catalogState } from "../lib/assetBridge.js";
import { D1 } from "../lib/d1Client.js";
import { logger } from "../lib/logger.js";

export const adminRouter = Router();

/**
 * GET /api/admin/players/search?q=...&limit=...
 *
 * Substring search across grudge id, account display name, and character
 * name. Returns each matching account with all of its characters and which
 * fields contributed to the match. Admin only.
 */
const searchSchema = z.object({
  q: z.string().min(1).max(128),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

function escapeLike(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

adminRouter.get("/players/search", requireAdmin, async (req, res) => {
  const parsed = searchSchema.safeParse({
    q: typeof req.query.q === "string" ? req.query.q.trim() : "",
    limit: req.query.limit,
  });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { q, limit } = parsed.data;
  const needle = `%${escapeLike(q)}%`;

  // Phase 1: find candidate account ids — accounts that match directly OR
  // own a character whose name matches. Capped at limit+1 so we can flag
  // truncation cleanly without paging logic.
  const fetchCap = limit + 1;

  // Pull a slightly-larger candidate set per source so we can detect "more
  // exists" without paging. Both queries have a deterministic ORDER BY so
  // results near the truncation boundary are stable across runs.
  const accountMatches = await db
    .select({
      id: accountsTable.id,
      grudgeId: accountsTable.grudgeId,
      grudgeMatched: sql<boolean>`(${accountsTable.grudgeId} ILIKE ${needle})`,
      displayMatched: sql<boolean>`(${accountsTable.displayName} ILIKE ${needle})`,
    })
    .from(accountsTable)
    .where(or(ilike(accountsTable.grudgeId, needle), ilike(accountsTable.displayName, needle)))
    .orderBy(asc(accountsTable.grudgeId), asc(accountsTable.id))
    .limit(fetchCap);

  const charNameMatches = await db
    .selectDistinct({
      accountId: charactersTable.accountId,
    })
    .from(charactersTable)
    .where(ilike(charactersTable.name, needle))
    .orderBy(asc(charactersTable.accountId))
    .limit(fetchCap);

  // Merge ids, remembering which fields contributed. The merge order is
  // (account-pass first, then char-pass) so when the union exceeds `limit`
  // the slice prefers accounts that matched on identity over ones found
  // only via a character name. That keeps the "showing N of more" boundary
  // deterministic and useful.
  type Flags = { grudgeId: boolean; displayName: boolean; characterName: boolean };
  const matched = new Map<string, Flags>();
  for (const r of accountMatches) {
    matched.set(r.id, {
      grudgeId: !!r.grudgeMatched,
      displayName: !!r.displayMatched,
      characterName: false,
    });
  }
  for (const r of charNameMatches) {
    const existing = matched.get(r.accountId);
    if (existing) {
      existing.characterName = true;
    } else {
      matched.set(r.accountId, { grudgeId: false, displayName: false, characterName: true });
    }
  }

  const candidateCount = matched.size;
  // We may or may not have seen *every* match — each source was capped at
  // `fetchCap`. So we report `hasMore` instead of an exact total.
  const hitFetchCap =
    accountMatches.length >= fetchCap || charNameMatches.length >= fetchCap;
  const accountIds = Array.from(matched.keys()).slice(0, limit);
  const hasMore = candidateCount > limit || hitFetchCap;

  if (accountIds.length === 0) {
    res.json({ q, returnedCount: 0, hasMore: false, results: [] });
    return;
  }

  // Phase 2: hydrate the bounded set.
  const accounts = await db
    .select()
    .from(accountsTable)
    .where(inArray(accountsTable.id, accountIds));
  const characters = await db
    .select()
    .from(charactersTable)
    .where(inArray(charactersTable.accountId, accountIds))
    .orderBy(desc(charactersTable.lastPlayedAt), desc(charactersTable.createdAt));

  const charsByAccount = new Map<string, typeof characters>();
  for (const c of characters) {
    const list = charsByAccount.get(c.accountId);
    if (list) {
      list.push(c);
    } else {
      charsByAccount.set(c.accountId, [c]);
    }
  }

  const results = accounts
    .map((a) => {
      const flags = matched.get(a.id)!;
      const matchedFields: string[] = [];
      if (flags.grudgeId) matchedFields.push("grudgeId");
      if (flags.displayName) matchedFields.push("displayName");
      if (flags.characterName) matchedFields.push("characterName");
      return { account: a, characters: charsByAccount.get(a.id) ?? [], matchedFields };
    })
    .sort((a, b) => a.account.grudgeId.localeCompare(b.account.grudgeId));

  res.json({ q, returnedCount: results.length, hasMore, results });
});

/**
 * GET /api/admin/accounts?limit=25&offset=0
 * Paginated list of all registered Grudge IDs, newest first.
 */
adminRouter.get("/accounts", requireAdmin, async (req, res) => {
  const limitNum  = Math.min(Number(req.query.limit)  || 25,  100);
  const offsetNum = Math.max(Number(req.query.offset) || 0,   0);

  const [countRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(accountsTable);

  const rows = await db
    .select({
      id:          accountsTable.id,
      grudgeId:    accountsTable.grudgeId,
      displayName: accountsTable.displayName,
      createdAt:   accountsTable.createdAt,
      updatedAt:   accountsTable.updatedAt,
      charCount: sql<number>`(SELECT count(*)::int FROM characters WHERE account_id = ${accountsTable.id})`,
    })
    .from(accountsTable)
    .orderBy(desc(accountsTable.createdAt))
    .limit(limitNum)
    .offset(offsetNum);

  res.json({ total: countRow?.n ?? 0, rows, limit: limitNum, offset: offsetNum });
});

/**
 * GET /api/admin/games
 * Grudge game sessions — table not yet in schema, returns stub structure.
 * Shape is defined here so the front-end can build the receiving UI now.
 */
adminRouter.get("/games", requireAdmin, async (_req, res) => {
  res.json({
    total:  0,
    active: 0,
    rows:   [] as {
      id: string; name: string; status: string;
      playerCount: number; createdAt: string;
    }[],
    status: "no_table",
  });
});

/**
 * GET /api/admin/servers
 * Grudge server registry — table not yet in schema, returns stub structure.
 */
adminRouter.get("/servers", requireAdmin, async (_req, res) => {
  res.json({
    total:  0,
    online: 0,
    rows:   [] as {
      id: string; name: string; region: string;
      status: string; playerCapacity: number; createdAt: string;
    }[],
    status: "no_table",
  });
});

adminRouter.get("/dashboard", requireAdmin, async (_req, res) => {
  const [accountsRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(accountsTable);
  const [charsRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(charactersTable);

  const prefabsByKindRows = await db
    .select({
      kind: prefabsTable.kind,
      n: sql<number>`count(*)::int`,
    })
    .from(prefabsTable)
    .groupBy(prefabsTable.kind);
  const prefabsByKind: Record<string, number> = {};
  let prefabsTotal = 0;
  for (const r of prefabsByKindRows) {
    prefabsByKind[r.kind] = r.n;
    prefabsTotal += r.n;
  }

  // Always probe D1 live so the dashboard reflects current health, not the
  // cached `catalogState()` snapshot from boot.
  const d1Avail = await D1.available();
  const cat     = catalogState();

  let assetsTotal = 0;
  let assetsBySource: Record<string, number> = {};
  let assetsError: string | null = null;
  if (d1Avail.ok) {
    try {
      const rows = await D1.rows<{ source: string; n: number }>(
        "SELECT source, count(*) AS n FROM gn_assets GROUP BY source",
      );
      for (const r of rows) {
        assetsBySource[r.source] = r.n;
        assetsTotal += r.n;
      }
    } catch (err) {
      assetsError = (err as Error).message;
    }
  }

  res.json({
    accounts: { total: accountsRow?.n ?? 0 },
    characters: { total: charsRow?.n ?? 0 },
    prefabs: { total: prefabsTotal, byKind: prefabsByKind },
    assets: { total: assetsTotal, bySource: assetsBySource, error: assetsError },
    d1: {
      available:    d1Avail.ok,
      cachedReason: cat.reason ?? null,
      checkedAt:    Date.now(),
      tokenSource:  d1Avail.tokenSource ?? null,
      lastError:    d1Avail.ok ? null : d1Avail.message,
    },
    serverTime: Date.now(),
  });
});

// ── API Connections ──────────────────────────────────────────────────────────
// Manage named API keys for external AI / tool services.
// Keys are stored in D1 and NEVER returned in full after creation.

const AC_DDL = `
  CREATE TABLE IF NOT EXISTS api_connections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'custom',
    base_url TEXT NOT NULL,
    api_key TEXT,
    notes TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )
`;

void (async () => {
  if (!D1.available()) return;
  try { await D1.query(AC_DDL, []); }
  catch (e) { logger.warn({ err: e }, "[apiConnections] table init failed"); }
})();

const acSchema = z.object({
  name:     z.string().min(1).max(100),
  provider: z.enum(["openai", "anthropic", "gemini", "ollama", "custom"]).default("custom"),
  base_url: z.string().url().max(500),
  api_key:  z.string().max(1000).optional(),
  notes:    z.string().max(2000).optional(),
});

function maskKey(key: string | null | undefined): string | null {
  if (!key) return null;
  return key.length > 4 ? `...${key.slice(-4)}` : "****";
}

adminRouter.get("/api-connections", requireAdmin, async (req, res) => {
  if (!D1.available()) return res.json({ rows: [] });
  try {
    const r = await D1.query<{
      id: string; name: string; provider: string; base_url: string;
      api_key: string | null; notes: string | null;
      created_at: number; updated_at: number;
    }>("SELECT id, name, provider, base_url, api_key, notes, created_at, updated_at FROM api_connections ORDER BY created_at DESC", []);
    res.json({
      rows: r.results.map(({ api_key, ...rest }) => ({
        ...rest,
        api_key_preview: maskKey(api_key),
        has_key: !!api_key,
      })),
    });
  } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

adminRouter.post("/api-connections", requireAdmin, async (req, res) => {
  const p = acSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.message });
  if (!D1.available()) return res.status(503).json({ error: "D1 unavailable" });
  const { name, provider, base_url, api_key, notes } = p.data;
  const id = crypto.randomUUID();
  const now = Date.now();
  try {
    await D1.query(
      "INSERT INTO api_connections (id, name, provider, base_url, api_key, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [id, name, provider, base_url, api_key ?? null, notes ?? null, now, now],
    );
    res.json({ id, name, provider, base_url, api_key_preview: maskKey(api_key), has_key: !!api_key, notes: notes ?? null, created_at: now, updated_at: now });
  } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

adminRouter.put("/api-connections/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  const p = acSchema.partial().safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.message });
  if (!D1.available()) return res.status(503).json({ error: "D1 unavailable" });
  const updates: string[] = [];
  const values: unknown[] = [];
  if (p.data.name     !== undefined) { updates.push("name = ?");     values.push(p.data.name); }
  if (p.data.provider !== undefined) { updates.push("provider = ?"); values.push(p.data.provider); }
  if (p.data.base_url !== undefined) { updates.push("base_url = ?"); values.push(p.data.base_url); }
  if (p.data.api_key  !== undefined) { updates.push("api_key = ?");  values.push(p.data.api_key || null); }
  if (p.data.notes    !== undefined) { updates.push("notes = ?");    values.push(p.data.notes || null); }
  if (updates.length === 0) return res.status(400).json({ error: "nothing to update" });
  updates.push("updated_at = ?");
  values.push(Date.now());
  values.push(id);
  try {
    await D1.query(`UPDATE api_connections SET ${updates.join(", ")} WHERE id = ?`, values);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

adminRouter.delete("/api-connections/:id", requireAdmin, async (req, res) => {
  if (!D1.available()) return res.status(503).json({ error: "D1 unavailable" });
  try {
    await D1.query("DELETE FROM api_connections WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: (e as Error).message }); }
});

adminRouter.post("/api-connections/:id/test", requireAdmin, async (req, res) => {
  if (!D1.available()) return res.status(503).json({ error: "D1 unavailable" });
  try {
    const row = await D1.one<{
      provider: string; base_url: string; api_key: string | null;
    }>("SELECT provider, base_url, api_key FROM api_connections WHERE id = ?", [req.params.id]);
    if (!row) return res.status(404).json({ error: "connection not found" });
    const { provider, base_url, api_key } = row;
    const base = base_url.replace(/\/$/, "");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (api_key) {
      if (provider === "anthropic") headers["x-api-key"] = api_key;
      else headers["Authorization"] = `Bearer ${api_key}`;
    }
    const testUrl = provider === "anthropic"
      ? `${base}/v1/models`
      : provider === "ollama"
        ? `${base}/api/tags`
        : `${base}/models`;
    const start = Date.now();
    const resp = await fetch(testUrl, { method: "GET", headers, signal: AbortSignal.timeout(8000) });
    const ms = Date.now() - start;
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      const modelCount = Array.isArray((data as {models?: unknown[]})?.models)
        ? (data as {models: unknown[]}).models.length
        : Array.isArray((data as {data?: unknown[]})?.data)
          ? (data as {data: unknown[]}).data.length
          : null;
      res.json({ ok: true, status: resp.status, ms, modelCount });
    } else {
      res.json({ ok: false, status: resp.status, ms, error: await resp.text().catch(() => resp.statusText) });
    }
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    res.json({ ok: false, error: msg });
  }
});

// ── AI Worker ────────────────────────────────────────────────────────────────
// Server-side proxy for AI provider chat — keeps API keys out of the browser.

type ChatMsg = { role: "user" | "assistant" | "system"; content: string };

const chatSchema = z.object({
  connection_id: z.string().min(1),
  model: z.string().optional(),
  messages: z.array(z.object({ role: z.enum(["user", "assistant", "system"]), content: z.string() })),
  max_tokens: z.number().int().min(1).max(15360).default(4096),
  context: z.string().optional(), // injected system context
});

adminRouter.post("/ai-worker/chat", requireAdmin, async (req, res) => {
  const p = chatSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.message });
  if (!D1.available()) return res.status(503).json({ error: "D1 unavailable" });

  const conn = await D1.one<{ provider: string; base_url: string; api_key: string | null }>(
    "SELECT provider, base_url, api_key FROM api_connections WHERE id = ?",
    [p.data.connection_id],
  ).catch(() => null);
  if (!conn) return res.status(404).json({ error: "connection not found" });

  const { provider, base_url, api_key } = conn;
  const base = base_url.replace(/\/$/, "");
  const hdrs: Record<string, string> = { "Content-Type": "application/json" };
  if (api_key) {
    if (provider === "anthropic") { hdrs["x-api-key"] = api_key; hdrs["anthropic-version"] = "2023-06-01"; }
    else hdrs["Authorization"] = `Bearer ${api_key}`;
  }

  let msgs: ChatMsg[] = p.data.messages;
  if (p.data.context) {
    const hasSys = msgs.some(m => m.role === "system");
    if (hasSys) {
      msgs = msgs.map(m => m.role === "system" ? { ...m, content: `${m.content}\n\n${p.data.context}` } : m);
    } else {
      msgs = [{ role: "system", content: p.data.context }, ...msgs];
    }
  }

  let body: unknown;
  let url: string;

  if (provider === "anthropic") {
    const sys = msgs.find(m => m.role === "system")?.content;
    const rest = msgs.filter(m => m.role !== "system");
    url = `${base}/v1/messages`;
    body = { model: p.data.model ?? "claude-3-5-haiku-20241022", max_tokens: p.data.max_tokens, ...(sys ? { system: sys } : {}), messages: rest };
  } else if (provider === "ollama") {
    url = `${base}/api/chat`;
    body = { model: p.data.model ?? "llama3.2", messages: msgs, stream: false };
  } else {
    url = `${base}/chat/completions`;
    body = { model: p.data.model ?? "gpt-4o-mini", messages: msgs, max_tokens: p.data.max_tokens };
  }

  try {
    const resp = await fetch(url, { method: "POST", headers: hdrs, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => resp.statusText);
      return res.status(resp.status).json({ error: `Provider ${resp.status}: ${txt.slice(0, 400)}` });
    }
    const data = await resp.json() as Record<string, unknown>;
    let content = "";
    if (provider === "anthropic") {
      content = ((data.content as {type: string; text: string}[]) ?? []).filter(b => b.type === "text").map(b => b.text).join("");
    } else if (provider === "ollama") {
      content = ((data.message as {content?: string}) ?? {}).content ?? "";
    } else {
      content = ((data.choices as {message?: {content?: string}}[]) ?? [])[0]?.message?.content ?? "";
    }
    res.json({ content, provider, model: p.data.model });
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});

adminRouter.get("/ai-worker/models/:id", requireAdmin, async (req, res) => {
  if (!D1.available()) return res.status(503).json({ error: "D1 unavailable" });
  const conn = await D1.one<{ provider: string; base_url: string; api_key: string | null }>(
    "SELECT provider, base_url, api_key FROM api_connections WHERE id = ?", [req.params.id],
  ).catch(() => null);
  if (!conn) return res.status(404).json({ error: "not found" });
  const { provider, base_url, api_key } = conn;
  const base = base_url.replace(/\/$/, "");
  const hdrs: Record<string, string> = {};
  if (api_key) {
    if (provider === "anthropic") { hdrs["x-api-key"] = api_key; hdrs["anthropic-version"] = "2023-06-01"; }
    else hdrs["Authorization"] = `Bearer ${api_key}`;
  }
  try {
    const url = provider === "anthropic" ? `${base}/v1/models` : provider === "ollama" ? `${base}/api/tags` : `${base}/models`;
    const resp = await fetch(url, { headers: hdrs, signal: AbortSignal.timeout(8000) });
    if (!resp.ok) return res.json({ models: [] });
    const d = await resp.json() as Record<string, unknown>;
    type ModelEntry = { id?: string; name?: string };
    const raw: ModelEntry[] = provider === "ollama"
      ? ((d.models as {name?: string}[]) ?? []).map(m => ({ id: m.name }))
      : ((d.data as ModelEntry[]) ?? (d.models as ModelEntry[]) ?? []);
    res.json({ models: raw.map(m => m.id ?? m.name ?? "").filter(Boolean) });
  } catch (e) {
    res.json({ models: [], error: (e as Error).message });
  }
});


adminRouter.get("/ai-worker/debug", requireAdmin, async (req, res) => {
  const d1ok = D1.available();
  let connections: unknown[] = [];
  if (d1ok) {
    try {
      const r = await D1.query<{ id: string; name: string; provider: string; base_url: string }>(
        "SELECT id, name, provider, base_url FROM api_connections ORDER BY created_at DESC", [],
      );
      connections = r.results;
    } catch {}
  }
  res.json({ d1: d1ok, connections, serverTime: Date.now(), nodeVersion: process.version });
});
