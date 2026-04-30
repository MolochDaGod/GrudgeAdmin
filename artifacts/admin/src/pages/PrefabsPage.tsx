import { useEffect, useMemo, useState } from "react";
import {
  useListPrefabs, useCreatePrefab, useUpdatePrefab, useDeletePrefab,
  getListPrefabsQueryKey, type Prefab, type PrefabKind, type UpsertPrefabRequest,
} from "@workspace/api-client-react";
import { AssetViewerModal } from "../components/AssetViewerModal";
import { useAuth } from "../lib/authContext";

const KINDS: PrefabKind[] = ["monster","npc","player_body","item","vfx","container","structure"];

type EditableState = {
  id: string; kind: PrefabKind; name: string; description: string;
  modelPath: string; texturePath: string; scale: string; tagsCsv: string;
  draft: boolean; dataJson: string;
};

function blankState(): EditableState {
  return { id: "", kind: "monster", name: "", description: "", modelPath: "", texturePath: "", scale: "1", tagsCsv: "", draft: true, dataJson: "{}" };
}

function toEditable(p: Prefab): EditableState {
  return { id: p.id, kind: p.kind, name: p.name, description: p.description ?? "", modelPath: p.modelPath ?? "", texturePath: p.texturePath ?? "", scale: String(p.scale), tagsCsv: (p.tags ?? []).join(", "), draft: p.draft, dataJson: JSON.stringify(p.data ?? {}, null, 2) };
}

function buildRequest(s: EditableState): UpsertPrefabRequest | { error: string } {
  if (!s.id.trim()) return { error: "id is required" };
  if (!s.name.trim()) return { error: "name is required" };
  let parsed: unknown;
  try { parsed = JSON.parse(s.dataJson || "{}"); }
  catch (err) { return { error: `data is not valid JSON: ${err instanceof Error ? err.message : String(err)}` }; }
  const scaleNum = Number(s.scale);
  if (Number.isNaN(scaleNum) || scaleNum <= 0) return { error: "scale must be a positive number" };
  return { id: s.id.trim(), kind: s.kind, name: s.name.trim(), description: s.description.trim() || null, modelPath: s.modelPath.trim() || null, texturePath: s.texturePath.trim() || null, scale: scaleNum, data: parsed, tags: s.tagsCsv.split(",").map((t) => t.trim()).filter((t) => t.length > 0), draft: s.draft };
}

const inputCls = "w-full rounded border border-gs-border bg-gs-bg px-2 py-1.5 text-xs text-gs-parch outline-none focus:border-gs-gold transition-colors disabled:opacity-40";

const KIND_COLOR: Record<string, string> = {
  monster: "#cc3333", npc: "#3388cc", player_body: "#33aa55", item: "#f59e0b", vfx: "#a855f7", container: "#38bdf8", structure: "#888",
};

function PrefabIcon({ url, kind, size }: { url: string | null; kind: string; size: number }) {
  const color = KIND_COLOR[kind] ?? "#555";
  const dim = `${size}px`;
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [url]);
  if (url && !broken) {
    return <img src={url} alt="" loading="lazy" width={size} height={size} onError={() => setBroken(true)} style={{ width: dim, height: dim }} className="shrink-0 rounded border border-gs-border bg-gs-bg object-contain" />;
  }
  return (
    <span style={{ width: dim, height: dim, borderColor: color + "60", color }} className="flex shrink-0 items-center justify-center rounded border bg-gs-bg text-[10px] font-heading uppercase">
      {kind.slice(0, 2)}
    </span>
  );
}

function iconUrlOf(p: Prefab): string | null {
  const data = p.data as Record<string, unknown> | null | undefined;
  const url = data?.iconUrl;
  return typeof url === "string" && url.length > 0 ? url : null;
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block ${wide ? "md:col-span-2" : ""}`}>
      <span className="mb-1 block text-[9px] uppercase tracking-[0.2em] text-gs-silent font-heading">{label}</span>
      {children}
    </label>
  );
}

export function PrefabsPage() {
  const { isAdmin } = useAuth();
  const [kindFilter, setKindFilter] = useState<PrefabKind | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditableState>(blankState);
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; filename: string } | null>(null);

  const listParams = { ...(kindFilter !== "all" && { kind: kindFilter }), includeDrafts: true };
  const list = useListPrefabs(listParams, { query: { queryKey: getListPrefabsQueryKey(listParams), refetchOnWindowFocus: false } });
  const createMut = useCreatePrefab();
  const updateMut = useUpdatePrefab();
  const deleteMut = useDeletePrefab();

  const filteredRows = useMemo(() => {
    const rows = list.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q));
  }, [list.data, search]);

  useEffect(() => {
    if (!selectedId) return;
    const found = (list.data ?? []).find((p) => p.id === selectedId);
    if (found) { setEditor(toEditable(found)); setMode("edit"); }
  }, [selectedId, list.data]);

  function handleNew(): void { setSelectedId(null); setEditor(blankState()); setMode("create"); setError(null); setNotice(null); }

  async function handleSave(): Promise<void> {
    if (!isAdmin) return;
    setError(null); setNotice(null);
    const built = buildRequest(editor);
    if ("error" in built) { setError(built.error); return; }
    try {
      if (mode === "create") {
        const created = await createMut.mutateAsync({ data: built });
        setNotice(`Created ${created.id}`); setSelectedId(created.id); setMode("edit");
      } else {
        const updated = await updateMut.mutateAsync({ id: editor.id, data: built });
        setNotice(`Saved ${updated.id} (v${updated.version})`);
      }
      await list.refetch();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  }

  async function handleDelete(): Promise<void> {
    if (!isAdmin || mode !== "edit" || !editor.id) return;
    if (!window.confirm(`Delete prefab "${editor.id}"? This cannot be undone.`)) return;
    setError(null); setNotice(null);
    try {
      await deleteMut.mutateAsync({ id: editor.id });
      setNotice(`Deleted ${editor.id}`); handleNew(); await list.refetch();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  }

  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto grid max-w-7xl grid-cols-12 gap-4 px-6 py-6">
      {/* List panel */}
      <aside className="col-span-12 md:col-span-4 lg:col-span-3">
        <div className="rounded-lg border border-gs-border bg-gs-card">
          <div className="flex items-center justify-between border-b border-gs-border px-4 py-3">
            <h2 className="text-[10px] font-heading uppercase tracking-widest text-gs-gold-dim">Prefabs</h2>
            {isAdmin && (
              <button type="button" onClick={handleNew}
                className="rounded px-2.5 py-1 text-[9px] font-heading uppercase tracking-widest text-black transition hover:brightness-110"
                style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
                + New
              </button>
            )}
          </div>
          <div className="space-y-2 px-3 py-2">
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as PrefabKind | "all")}
              className="w-full rounded border border-gs-border bg-gs-bg px-2 py-1.5 text-[10px] text-gs-parch outline-none focus:border-gs-gold">
              <option value="all">All kinds</option>
              {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="search id or name"
              className="w-full rounded border border-gs-border bg-gs-bg px-2 py-1.5 text-[10px] text-gs-parch outline-none focus:border-gs-gold" />
          </div>
          <div className="max-h-[70vh] overflow-y-auto border-t border-gs-border">
            {list.isLoading && <p className="px-3 py-4 text-xs text-gs-dim font-heading">Loading…</p>}
            {list.isError && <p className="px-3 py-4 text-xs text-gs-red">{(list.error as Error).message}</p>}
            {!list.isLoading && filteredRows.length === 0 && <p className="px-3 py-4 text-xs text-gs-silent">No prefabs.</p>}
            <ul>
              {filteredRows.map((p) => {
                const active = p.id === selectedId;
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => setSelectedId(p.id)}
                      className={`flex w-full items-start gap-2 border-b border-gs-border/50 px-3 py-2.5 text-left text-xs transition ${active ? "bg-gs-muted border-l-2 border-gs-gold pl-[10px]" : "hover:bg-gs-surface/50"}`}>
                      <PrefabIcon url={iconUrlOf(p)} kind={p.kind} size={28} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex w-full items-center gap-1.5">
                          <span className={`truncate font-heading text-[10px] tracking-wide ${active ? "text-gs-gold" : "text-gs-parch"}`}>{p.name}</span>
                          {p.draft && <span className="ml-auto rounded px-1 py-0.5 text-[8px] uppercase tracking-wide" style={{ background: "#8c742020", color: "#d4af37", border: "1px solid #8c742060" }}>draft</span>}
                        </span>
                        <span className="truncate text-[9px] text-gs-silent font-code">{p.kind} · {p.id}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </aside>

      {/* Editor */}
      <section className="col-span-12 md:col-span-8 lg:col-span-9">
        <div className="rounded-lg border border-gs-border bg-gs-card p-5">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <PrefabIcon url={mode === "edit" ? iconUrlOf((list.data ?? []).find((p) => p.id === editor.id) ?? { data: {} } as Prefab) : null} kind={editor.kind} size={44} />
              <div>
                <h2 className="font-heading text-sm font-bold tracking-widest text-gs-parch">
                  {mode === "create" ? "New Prefab" : editor.id}
                </h2>
                {mode === "edit" && <p className="text-[9px] text-gs-silent font-code">{editor.kind}</p>}
              </div>
            </div>
            {isAdmin && (
              <div className="flex gap-2">
                {mode === "edit" && (
                  <button type="button" onClick={handleDelete} disabled={deleteMut.isPending}
                    className="rounded border border-gs-red/50 px-3 py-1.5 text-[10px] font-heading uppercase tracking-widest text-gs-red hover:bg-red-950/20 disabled:opacity-40 transition">
                    Delete
                  </button>
                )}
                <button type="button" onClick={handleSave} disabled={createMut.isPending || updateMut.isPending}
                  className="rounded px-3 py-1.5 text-[10px] font-heading uppercase tracking-widest text-black disabled:opacity-40 transition hover:brightness-110"
                  style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
                  {mode === "create" ? "Create" : "Save"}
                </button>
              </div>
            )}
            {!isAdmin && (
              <span className="text-[9px] uppercase tracking-widest text-gs-dim font-heading">Read only</span>
            )}
          </div>

          {error && <p className="mb-3 rounded border border-gs-red/40 bg-red-950/20 px-3 py-2 text-xs text-gs-red">{error}</p>}
          {notice && <p className="mb-3 rounded border border-gs-gold/30 bg-gs-muted px-3 py-2 text-xs text-gs-gold-dim">{notice}</p>}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="ID (slug)">
              <input value={editor.id} onChange={(e) => setEditor((s) => ({ ...s, id: e.target.value }))} disabled={mode === "edit" || !isAdmin} placeholder="monster_clown" className={inputCls} />
            </Field>
            <Field label="Kind">
              <select value={editor.kind} onChange={(e) => setEditor((s) => ({ ...s, kind: e.target.value as PrefabKind }))} disabled={!isAdmin} className={inputCls}>
                {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </Field>
            <Field label="Name">
              <input value={editor.name} onChange={(e) => setEditor((s) => ({ ...s, name: e.target.value }))} disabled={!isAdmin} placeholder="Sad Clown" className={inputCls} />
            </Field>
            <Field label="Scale">
              <input value={editor.scale} onChange={(e) => setEditor((s) => ({ ...s, scale: e.target.value }))} disabled={!isAdmin} inputMode="decimal" className={inputCls} />
            </Field>
            <Field label="Model path">
              <div className="flex gap-2">
                <input value={editor.modelPath} onChange={(e) => setEditor((s) => ({ ...s, modelPath: e.target.value }))} disabled={!isAdmin} placeholder="models/monster/clown/model.glb" className={inputCls} />
                <button type="button" onClick={() => editor.modelPath.trim() && setPreview({ url: `/api/assets/public/${editor.modelPath.trim()}`, filename: editor.modelPath.trim() })} disabled={!editor.modelPath.trim()}
                  className="rounded border border-gs-border px-2 py-1 text-[10px] text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch disabled:opacity-30 transition">
                  Preview
                </button>
              </div>
            </Field>
            <Field label="Texture path">
              <div className="flex gap-2">
                <input value={editor.texturePath} onChange={(e) => setEditor((s) => ({ ...s, texturePath: e.target.value }))} disabled={!isAdmin} placeholder="textures/clown/diffuse.png" className={inputCls} />
                <button type="button" onClick={() => editor.texturePath.trim() && setPreview({ url: `/api/assets/public/${editor.texturePath.trim()}`, filename: editor.texturePath.trim() })} disabled={!editor.texturePath.trim()}
                  className="rounded border border-gs-border px-2 py-1 text-[10px] text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch disabled:opacity-30 transition">
                  Preview
                </button>
              </div>
            </Field>
            <Field label="Tags (comma-separated)" wide>
              <input value={editor.tagsCsv} onChange={(e) => setEditor((s) => ({ ...s, tagsCsv: e.target.value }))} disabled={!isAdmin} placeholder="boss, ranged, undead" className={inputCls} />
            </Field>
            <Field label="Description" wide>
              <textarea value={editor.description} onChange={(e) => setEditor((s) => ({ ...s, description: e.target.value }))} disabled={!isAdmin} rows={2} className={inputCls} />
            </Field>
            {isAdmin && (
              <Field label="Draft">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-gs-dim">
                  <input type="checkbox" checked={editor.draft} onChange={(e) => setEditor((s) => ({ ...s, draft: e.target.checked }))} className="h-3.5 w-3.5 accent-gs-gold" />
                  Hidden from non-admin clients
                </label>
              </Field>
            )}
          </div>

          <div className="mt-5">
            <div className="mb-1 text-[9px] uppercase tracking-[0.2em] text-gs-silent font-heading">Data (JSON)</div>
            <textarea value={editor.dataJson} onChange={(e) => setEditor((s) => ({ ...s, dataJson: e.target.value }))} disabled={!isAdmin} rows={18} spellCheck={false}
              className="w-full rounded border border-gs-border bg-gs-bg p-3 text-[11px] text-gs-cyan font-code outline-none focus:border-gs-gold disabled:opacity-50 transition-colors" />
          </div>
        </div>
      </section>

      {preview && <AssetViewerModal url={preview.url} filename={preview.filename} title={preview.filename} onClose={() => setPreview(null)} />}
    </div>
    </div>
  );
}
