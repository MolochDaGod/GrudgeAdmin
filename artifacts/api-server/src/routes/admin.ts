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
