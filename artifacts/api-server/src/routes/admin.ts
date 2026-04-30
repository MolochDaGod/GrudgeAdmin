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
import { sql } from "drizzle-orm";
import { requireAdmin } from "../lib/adminAuth.js";
import { catalogState } from "../lib/assetBridge.js";
import { D1 } from "../lib/d1Client.js";

export const adminRouter = Router();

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
