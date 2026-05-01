/**
 * AssetsPage — two-panel asset workspace.
 *
 * Left panel  : catalog list + upload + infra status
 * Right panel : inline AssetViewer (3-D orbit viewer with GLB / OBJ / GLTF export)
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from "react";
import { adminFetch } from "../lib/adminFetch";
import { AssetViewer, AssetViewerEmpty, type AssetInfo } from "../components/AssetViewer";
import { ContextMenu, type ContextMenuItem } from "../components/ContextMenu";
import { useAuth } from "../lib/authContext";

/** Plain fetch for now-public asset read endpoints (no admin token required). */
async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init);
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`${res.status} ${msg}`);
  }
  return res.json() as Promise<T>;
}

/* ── types ── */
type AssetRow = {
  id: string;
  path: string;
  source?: string | null;
  r2_bucket?: string | null;
  r2_key?: string | null;
  content_type?: string | null;
  size_bytes?: number | null;
  public_url?: string | null;
  updated_at?: number | null;
  tags?: string[];
};
type ListResponse = { rows: AssetRow[]; total: number };
type UploadResponse = { id: string; key: string; bucket: string; url: string; expiresIn: number; headers: Record<string, string>; catalog: string };
type ConvertResponse = { ok: boolean; targetKey?: string; targetPath?: string; sizeBytes?: number; durationMs?: number; warnings?: string | null; warning?: string; error?: string };
type BridgeStatus = { available: boolean; reason?: string | null };
type R2BucketInfo = { available: boolean; buckets?: { assets?: string | null; objectstore?: string | null }; reason?: string | null };

type BridgeStatusRaw = {
  catalog?: { available?: boolean };
  r2?: { ok?: boolean; error?: string; buckets?: { assets?: string; objectstore?: string } };
};
type R2BucketsRaw = { buckets?: { assets?: string | null; objectstore?: string | null } };

const CONVERTIBLE_EXTS = new Set(["fbx","obj","dae","3ds","ply","stl","blend","gltf","x","ms3d","lwo","md5mesh"]);
const MODEL_EXTS       = new Set(["glb","gltf","fbx","obj","dae"]);
const IMAGE_EXTS       = new Set(["png","jpg","jpeg","webp","gif","svg","avif","bmp"]);

/* ── helpers ── */
function extOf(p: string): string {
  const dot = p.lastIndexOf(".");
  return dot < 0 ? "" : p.slice(dot + 1).toLowerCase();
}
function withGlb(p: string): string {
  const dot = p.lastIndexOf(".");
  return dot > 0 ? `${p.slice(0, dot)}.glb` : `${p}.glb`;
}
function fmtBytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(2)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}
function fmtDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString();
}
function extIcon(ext: string): string {
  if (MODEL_EXTS.has(ext)) return "▲";
  if (IMAGE_EXTS.has(ext)) return "◉";
  return "·";
}
function extIconColor(ext: string): string {
  if (ext === "glb" || ext === "gltf") return "text-gs-gold";
  if (MODEL_EXTS.has(ext)) return "text-gs-cyan";
  if (IMAGE_EXTS.has(ext)) return "text-gs-green";
  return "text-gs-silent";
}

/* ── small UI pieces ── */
const inputCls =
  "rounded border border-gs-border bg-gs-bg px-2 py-1.5 text-xs text-gs-parch outline-none focus:border-gs-gold transition-colors placeholder:text-gs-silent";

function InfraDot({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="inline-block h-1.5 w-1.5 rounded-full bg-gs-silent animate-pulse" />;
  return (
    <span className={`inline-block h-1.5 w-1.5 rounded-full ${ok ? "bg-gs-green shadow-[0_0_4px_#33aa55]" : "bg-gs-red"}`} />
  );
}

type MacroCat = "all" | "3d" | "2d" | "vfx" | "sound" | "topdown";

const MACRO_CATS: { id: MacroCat; label: string; icon: string; ext?: string; q?: string }[] = [
  { id: "all",     label: "All",      icon: "⬡" },
  { id: "3d",      label: "3D",       icon: "▲", ext: "glb,gltf,fbx,obj,dae" },
  { id: "2d",      label: "2D",       icon: "◉", ext: "png,jpg,jpeg,webp,gif,svg,avif,bmp" },
  { id: "vfx",     label: "VFX",      icon: "✦", q: "vfx" },
  { id: "sound",   label: "Sound",    icon: "♪", ext: "mp3,wav,ogg,flac,m4a" },
  { id: "topdown", label: "Top-Down", icon: "⊞", q: "groundrts" },
];

/* ══════════════════════════════════════════════════════════════════
   Page
══════════════════════════════════════════════════════════════════ */
export function AssetsPage() {
  const { isAdmin } = useAuth();

  /* infrastructure */
  const [bridge, setBridge] = useState<BridgeStatus | null>(null);
  const [r2, setR2]         = useState<R2BucketInfo | null>(null);

  /* catalog */
  const [rows, setRows]           = useState<AssetRow[]>([]);
  const [total, setTotal]         = useState(0);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [notice, setNotice]       = useState<string | null>(null);

  /* filters */
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<"all" | "gcs" | "r2">("all");
  const [macro, setMacro]   = useState<MacroCat>("all");

  /* selection */
  const [selected, setSelected] = useState<AssetRow | null>(null);
  const [mobileShowViewer, setMobileShowViewer] = useState(false);

  /* upload (admin) */
  const [uploadKey, setUploadKey]   = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading]   = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /* context menu */
  const [menu, setMenu] = useState<{ x: number; y: number; row: AssetRow } | null>(null);

  /* convert */
  const [convertingId, setConvertingId] = useState<string | null>(null);

  /* ── load infra status + initial catalog ── */
  useEffect(() => {
    void (async () => {
      const [rawBridge, rawR2] = await Promise.all([
        apiFetch<BridgeStatusRaw>("/assets/bridge/status").catch(() => null),
        adminFetch<R2BucketsRaw>("/assets/storage/r2/buckets").catch(() => null),
      ]);
      setBridge(rawBridge
        ? { available: rawBridge.catalog?.available ?? false }
        : { available: false, reason: "Failed to reach API" });
      setR2(rawR2
        ? { available: true, buckets: rawR2.buckets ?? undefined }
        : rawBridge?.r2?.ok
          ? { available: true, buckets: rawBridge.r2.buckets }
          : { available: false });
      void refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(async (overrideMacro?: MacroCat): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const activeMacro = overrideMacro ?? macro;
      const params = new URLSearchParams({ limit: "500" });
      const cat = MACRO_CATS.find(c => c.id === activeMacro);
      // Macro category provides server-side extension or path filter.
      if (cat?.ext) params.set("ext", cat.ext);
      // User search overrides macro q; macro q only applies when user isn't typing.
      if (search)       params.set("q", search);
      else if (cat?.q)  params.set("q", cat.q);
      if (source !== "all") params.set("source", source);
      const data = await apiFetch<ListResponse>(`/assets?${params.toString()}`);
      setRows(data.rows ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [search, source, macro]);

  /* filtering is server-side; rows is already the filtered set */
  const filtered = rows;

  /* ── upload ── */
  async function handleUpload(): Promise<void> {
    if (!isAdmin || !uploadFile) { setError("Select a file first."); return; }
    const key = (uploadKey || uploadFile.name).trim();
    if (!key) { setError("Object key is required."); return; }
    setUploading(true); setError(null); setNotice(null);
    try {
      const presign = await adminFetch<UploadResponse>("/assets/upload", {
        method: "POST",
        body: JSON.stringify({ key, contentType: uploadFile.type || "application/octet-stream" }),
      });
      const putRes = await fetch(presign.url, { method: "PUT", headers: presign.headers, body: uploadFile });
      if (!putRes.ok) throw new Error(`R2 PUT failed: ${putRes.status}`);
      await adminFetch("/assets/upload/complete", { method: "POST", body: JSON.stringify({ id: presign.id }) });
      setNotice(`Uploaded ${key} (${fmtBytes(uploadFile.size)})`);
      setUploadKey(""); setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  }

  /* ── delete ── */
  async function handleDelete(id: string): Promise<void> {
    if (!isAdmin) return;
    if (!window.confirm(`Delete asset "${id}"? Object stays in R2.`)) return;
    try {
      await adminFetch(`/assets/${encodeURIComponent(id)}`, { method: "DELETE" });
      setNotice(`Deleted ${id}`);
      if (selected?.id === id) setSelected(null);
      void refresh();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  }

  /* ── server-side convert ── */
  async function handleConvert(row: AssetRow): Promise<void> {
    if (!isAdmin) return;
    setConvertingId(row.id); setError(null);
    setNotice(`Converting ${row.path} → GLB…`);
    try {
      const res = await adminFetch<ConvertResponse>(
        `/assets/${encodeURIComponent(row.id)}/convert`,
        { method: "POST", body: JSON.stringify({}) },
      );
      if (res.ok) {
        const s = res.durationMs ? (res.durationMs / 1000).toFixed(1) : "?";
        setNotice(`Converted → ${res.targetPath} (${fmtBytes(res.sizeBytes ?? 0)} in ${s}s)`);
      } else {
        setError(res.warning ?? res.error ?? "Conversion failed");
      }
      void refresh();
    } catch (err) { setError((err as Error).message); }
    finally { setConvertingId(null); }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0] ?? null;
    setUploadFile(file);
    if (file && !uploadKey) setUploadKey(file.name);
  }

  function handleSelect(row: AssetRow): void {
    setSelected(row);
    setMobileShowViewer(true);
  }

  function openContextMenu(e: MouseEvent<HTMLElement>, row: AssetRow): void {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, row });
  }

  // An asset is "R2 available" when it has an r2_key OR a public_url (CDN link).
  // GCS-only assets (migrated from legacy storage) have neither — serve_url
  // would 404 for those, so we set it to null so the viewer shows a placeholder.
  const selectedHasR2 = !!(selected?.r2_key || selected?.public_url);

  const assetInfo: AssetInfo | null = selected
    ? {
        id:           selected.id,
        path:         selected.path,
        public_url:   selected.public_url ?? null,
        // serve_url proxies R2 through our Express server, bypassing the CDN's
        // CORS restriction (Access-Control-Allow-Origin: grudgewarlords.com only).
        // Only set when the asset actually exists in R2.
        serve_url:    selectedHasR2 ? `/api/assets/serve/${encodeURIComponent(selected.id)}` : null,
        content_type: selected.content_type,
        size_bytes:   selected.size_bytes,
        source:       selected.source,
        updated_at:   selected.updated_at,
        tags:         selected.tags,
      }
    : null;

  /* ══════════════════════════════════════════════════════════
     Render
  ══════════════════════════════════════════════════════════ */
  return (
    <div className="flex h-full overflow-hidden bg-gs-bg">

      {/* ══ LEFT PANEL ══ */}
      <aside className={`flex w-80 shrink-0 flex-col border-r border-gs-border bg-gs-panel overflow-hidden ${mobileShowViewer ? "hidden lg:flex" : "flex"}`}>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-gs-border px-4 py-3 shrink-0">
          <div>
            <h1 className="text-xs font-heading font-bold uppercase tracking-widest text-gs-parch">Assets</h1>
            <p className="text-[9px] text-gs-silent mt-0.5">
              {loading ? "loading…" : `${filtered.length.toLocaleString()} of ${total.toLocaleString()} shown`}
            </p>
          </div>
          {/* Infra status dots */}
          <div className="flex items-center gap-2">
            <span title={bridge ? (bridge.available ? "D1 catalog: ok" : `D1: ${bridge.reason}`) : "Checking D1…"} className="flex items-center gap-1 cursor-default">
              <InfraDot ok={bridge ? bridge.available : null} />
              <span className="text-[8px] text-gs-silent font-heading uppercase">D1</span>
            </span>
            <span title={r2 ? (r2.available ? "R2 storage: ok" : `R2: ${r2.reason}`) : "Checking R2…"} className="flex items-center gap-1 cursor-default">
              <InfraDot ok={r2 ? r2.available : null} />
              <span className="text-[8px] text-gs-silent font-heading uppercase">R2</span>
            </span>
            <button type="button" onClick={() => void refresh()}
              className="rounded border border-gs-border px-2 py-0.5 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition"
              title="Refresh catalog">
              ↺
            </button>
          </div>
        </div>

        {/* Macro category pills */}
        <div className="flex gap-1 overflow-x-auto px-3 py-2 shrink-0 border-b border-gs-border scrollbar-none">
          {MACRO_CATS.map((cat) => {
            const active = macro === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => { setMacro(cat.id); void refresh(cat.id); }}
                className={`flex items-center gap-1 whitespace-nowrap rounded px-2.5 py-1 text-[9px] font-heading uppercase tracking-widest transition-all shrink-0 ${
                  active
                    ? "bg-gs-gold text-black shadow-[0_0_8px_rgba(212,175,55,0.4)]"
                    : "border border-gs-border text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch"
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-1.5 border-b border-gs-border px-3 py-2 shrink-0">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void refresh(); }}
            placeholder="Search path…"
            className={`${inputCls} w-full`}
          />
          <select value={source} onChange={(e) => {
              setSource(e.target.value as "all"|"gcs"|"r2");
              void refresh();
            }}
            className={`${inputCls} w-full text-[10px]`}>
            <option value="all">All sources</option>
            <option value="r2">R2 only</option>
            <option value="gcs">GCS only</option>
          </select>
        </div>

        {/* Upload — admin only */}
        {isAdmin && (
          <details className="border-b border-gs-border shrink-0 group">
            <summary className="flex cursor-pointer items-center justify-between px-4 py-2.5 text-[9px] font-heading uppercase tracking-widest text-gs-gold-dim hover:text-gs-gold transition select-none list-none">
              <span>Upload to R2</span>
              <span className="text-gs-border group-open:rotate-90 transition-transform">▶</span>
            </summary>
            <div className="flex flex-col gap-2 px-3 pb-3 pt-1">
              <p className="text-[9px] text-gs-silent font-code leading-relaxed">
                Path convention: <span className="text-gs-dim">models/&lt;kind&gt;/&lt;id&gt;/model.glb</span>
              </p>
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileChange}
                className="block w-full text-[10px] text-gs-dim file:mr-2 file:rounded file:border-0 file:bg-gs-muted file:px-2 file:py-1 file:text-[9px] file:font-heading file:uppercase file:tracking-wide file:text-gs-parch hover:file:bg-gs-surface"
              />
              <input
                value={uploadKey}
                onChange={(e) => setUploadKey(e.target.value)}
                placeholder="object key (path in bucket)"
                className={`${inputCls} w-full`}
              />
              <button
                type="button"
                onClick={() => void handleUpload()}
                disabled={uploading || !uploadFile}
                className="w-full rounded py-1.5 text-[10px] font-heading uppercase tracking-widest text-black disabled:opacity-40 hover:brightness-110 transition"
                style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}
              >
                {uploading ? "Uploading…" : "Upload file"}
              </button>
            </div>
          </details>
        )}

        {/* Messages */}
        {error  && <p className="mx-3 mt-2 rounded border border-gs-red/40 bg-red-950/20 px-2 py-1.5 text-[10px] text-gs-red shrink-0">{error}</p>}
        {notice && <p className="mx-3 mt-2 rounded border border-gs-gold/30 bg-gs-muted px-2 py-1.5 text-[10px] text-gs-gold-dim shrink-0">{notice}</p>}

        {/* Asset list */}
        <div className="flex-1 overflow-y-auto">
          {loading && (
            <div className="flex items-center justify-center py-10">
              <span className="inline-block h-4 w-4 animate-spin rounded-full border border-gs-gold border-t-transparent" />
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <p className="px-4 py-6 text-center text-[10px] text-gs-silent">No assets found.</p>
          )}
          <ul className="divide-y divide-gs-border/30">
            {filtered.map((row) => {
              const ext = extOf(row.path);
              const name = row.path.split("/").pop() ?? row.path;
              const isSelected = selected?.id === row.id;
              const isConverting = convertingId === row.id;
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(row)}
                    onContextMenu={(e) => openContextMenu(e, row)}
                    className={`group flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition ${isSelected ? "bg-gs-muted border-l-2 border-gs-gold pl-[10px]" : "hover:bg-gs-surface/40"}`}
                  >
                    {/* icon */}
                    <span className={`mt-0.5 shrink-0 font-heading text-[11px] ${extIconColor(ext)}`} aria-hidden>
                      {extIcon(ext)}
                    </span>
                    {/* text */}
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[10px] font-heading leading-tight ${isSelected ? "text-gs-gold" : "text-gs-parch group-hover:text-gs-parch"}`}>
                        {name}
                        {isConverting && <span className="ml-2 animate-pulse text-[8px] text-gs-gold">converting…</span>}
                      </span>
                      <span className="block truncate text-[9px] font-code text-gs-silent leading-tight">
                        {row.path.includes("/") ? row.path.slice(0, row.path.lastIndexOf("/")) + "/" : ""}
                      </span>
                      <span className="flex items-center gap-2 mt-0.5">
                        <span className={`text-[8px] uppercase tracking-widest font-heading ${ext === "glb" || ext === "gltf" ? "text-gs-gold-dim" : "text-gs-silent"}`}>.{ext}</span>
                        <span className="text-[8px] text-gs-silent">{fmtBytes(row.size_bytes)}</span>
                        {!(row.r2_key || row.public_url) ? (
                          <span className="rounded-sm border border-amber-800/60 bg-amber-950/40 px-1 py-px text-[7px] uppercase tracking-widest text-amber-600 font-heading leading-none">
                            GCS
                          </span>
                        ) : (
                          row.source && <span className="text-[8px] text-gs-silent">{row.source}</span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      {/* ══ RIGHT PANEL — viewer ══ */}
      <div className={`flex-1 overflow-hidden ${mobileShowViewer ? "flex flex-col" : "hidden lg:flex lg:flex-col"}`}>
        {/* Mobile back button */}
        <div className="flex items-center gap-2 border-b border-gs-border bg-gs-panel px-3 py-2 lg:hidden shrink-0">
          <button type="button" onClick={() => setMobileShowViewer(false)}
            className="text-[10px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-parch transition">
            ← Back to list
          </button>
        </div>

        {/* Viewer or empty state */}
        <div className="flex-1 overflow-hidden">
          {assetInfo ? (
            <AssetViewer asset={assetInfo} />
          ) : (
            <AssetViewerEmpty />
          )}
        </div>
      </div>

      {/* Context menu */}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          title={<span className="font-code normal-case">{menu.row.path.split("/").pop()}</span>}
          items={buildContextMenu(menu.row, {
            onSelect: (row) => handleSelect(row),
            onConvert: (row) => void handleConvert(row),
            onCopyPath: (row) => void navigator.clipboard.writeText(row.path),
            onCopyUrl: (row) => row.public_url ? void navigator.clipboard.writeText(row.public_url) : undefined,
            onDelete: (row) => void handleDelete(row.id),
            convertingId,
            isAdmin,
          })}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

/* ── context menu builder ── */
interface MenuHandlers {
  onSelect: (row: AssetRow) => void;
  onConvert: (row: AssetRow) => void;
  onCopyPath: (row: AssetRow) => void;
  onCopyUrl: (row: AssetRow) => void;
  onDelete: (row: AssetRow) => void;
  convertingId: string | null;
  isAdmin: boolean;
}

function buildContextMenu(row: AssetRow, h: MenuHandlers): ContextMenuItem[] {
  const ext = extOf(row.path);
  const isSourceMesh = CONVERTIBLE_EXTS.has(ext);
  const targetGlb = isSourceMesh ? withGlb(row.path) : null;
  const isConverting = h.convertingId === row.id;
  return [
    {
      label: "Open in viewer",
      onSelect: () => h.onSelect(row),
    },
    {
      label: isConverting ? "Converting…" : "Convert to GLB (server-side)",
      hint: isSourceMesh ? `→ ${targetGlb}` : `not convertible (.${ext || "?"})`,
      disabled: !isSourceMesh || isConverting || !row.r2_key || !h.isAdmin,
      onSelect: () => h.onConvert(row),
    },
    {
      label: "Copy path",
      hint: row.path,
      onSelect: () => h.onCopyPath(row),
    },
    {
      label: "Copy public URL",
      hint: row.public_url ?? "no public URL",
      disabled: !row.public_url,
      onSelect: () => h.onCopyUrl(row),
    },
    ...(h.isAdmin
      ? [{ label: "Delete from catalog", danger: true as const, onSelect: () => h.onDelete(row) }]
      : []),
  ];
}
