/**
 * Character routes — multi-character per account.
 *
 *   GET    /api/characters?accountId=  — list characters for an account
 *   POST   /api/characters             — create a new character
 *   GET    /api/characters/:id         — read one
 *   PUT    /api/characters/:id         — update name/config/saveData
 *   DELETE /api/characters/:id         — delete (cascades save)
 */
import { Router } from "express";
import { z } from "zod";
import { db, charactersTable } from "@workspace/db";
import { eq, sql, desc } from "drizzle-orm";

const uuid = z.string().uuid();

const createSchema = z.object({
  accountId: uuid,
  name: z.string().min(1).max(64),
  config: z.unknown(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(64).optional(),
  config: z.unknown().optional(),
  saveData: z.unknown().optional(),
  touchLastPlayed: z.boolean().optional(),
});

export const charactersRouter = Router();

charactersRouter.get("/", async (req, res) => {
  const parsed = uuid.safeParse(req.query.accountId);
  if (!parsed.success) {
    res.status(400).json({ error: "accountId (uuid) is required" });
    return;
  }
  const rows = await db
    .select()
    .from(charactersTable)
    .where(eq(charactersTable.accountId, parsed.data))
    .orderBy(desc(charactersTable.lastPlayedAt), desc(charactersTable.createdAt));
  res.json(rows);
});

charactersRouter.post("/", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [row] = await db
    .insert(charactersTable)
    .values({
      accountId: parsed.data.accountId,
      name: parsed.data.name,
      config: parsed.data.config as object,
      saveData: null,
    })
    .returning();
  res.status(201).json(row);
});

charactersRouter.get("/:id", async (req, res) => {
  const id = uuid.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "invalid id" });
    return;
  }
  const row = await db.query.charactersTable.findFirst({
    where: eq(charactersTable.id, id.data),
  });
  if (!row) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json(row);
});

charactersRouter.put("/:id", async (req, res) => {
  const id = uuid.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "invalid id" });
    return;
  }
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const patch: Record<string, unknown> = { updatedAt: sql`now()` };
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.config !== undefined) patch.config = parsed.data.config;
  if (parsed.data.saveData !== undefined) patch.saveData = parsed.data.saveData;
  if (parsed.data.touchLastPlayed) patch.lastPlayedAt = sql`now()`;
  const [row] = await db
    .update(charactersTable)
    .set(patch)
    .where(eq(charactersTable.id, id.data))
    .returning();
  if (!row) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json(row);
});

charactersRouter.delete("/:id", async (req, res) => {
  const id = uuid.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "invalid id" });
    return;
  }
  const r = await db
    .delete(charactersTable)
    .where(eq(charactersTable.id, id.data))
    .returning({ id: charactersTable.id });
  if (r.length === 0) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.status(204).end();
});
