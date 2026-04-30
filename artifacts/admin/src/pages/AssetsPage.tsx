import { useEffect, useState, type ChangeEvent, type MouseEvent } from "react";
import { adminFetch } from "../lib/adminFetch";
import { AssetViewerModal } from "../components/AssetViewerModal";
import { ContextMenu, type ContextMenuItem } from "../components/ContextMenu";
import { useAuth } from "../lib/authContext";

const CONVERTIBLE_EXTS = new Set(["fbx","obj","dae","3ds","ply","stl","blend","gltf","x","ms3d","lwo","md5mesh"]);

function extOf(path: string): string {
  const dot = path.lastIndexOf(".");
  return dot < 0 ? "" : path.slice(dot + 1).toLowerCase();
}
function withGlb(path: string): string {
  const dot = path.lastIndexOf(".");
  return dot > 0 ? `${path.slice(0, dot)}.glb` : `${path}.glb`;
}
function fmtBytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
function fmtDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString();
}

interface ConvertResponse { ok: boolean; targetKey?: string; targetPath?: string; sizeBytes?: number; durationMs?: number; warnings?: string | null; warning?: string; catalogError?: string; error?: string; }
type AssetRow = { id: string; path: string; source?: string | null; r2_bucket?: string | null; r2_key?: string | null; content_type?: string | null; size_bytes?: number | null; public_url?: string | null; updated_at?: number | null; tags?: string[]; };
type ListResponse = { rows: AssetRow[]; total: number };
type UploadResponse = { id: string; key: string; bucket: string; url: string; expiresIn: number; headers: Record<string, string>; catalog: string; };
type BridgeStatus = { available: boolean; reason?: string | null; d1?: { databaseId?: string | null; accountId?: string | null }; };
type R2BucketInfo = { available: boolean; buckets?: { assets?: string | null; objectstore?: string | null }; reason?: string | null; };

function GoldButton({ onClick, disabled, children, variant = "primary" }: {
  onClick: () => void; disabled?: boolean; children: React.ReactNode; variant?: "primary" | "ghost" | "danger";
}) {
  const styles = {
    primary: { style: { background: "linear-gradient(135deg,#d4af37,#8c7420)" }, className: "text-black font-heading uppercase tracking-widest text-[10px]" },
    ghost: { style: {}, className: "border border-gs-border text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch font-heading uppercase tracking-widest text-[10px]" },
    danger: { style: {}, className: "border border-gs-red/60 text-gs-red hover:bg-red-950/20 text-[10px]" },
  }[variant];
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={styles.style}
      className={`rounded px-3 py-1.5 transition disabled:opacity-40 disabled:cursor-not-allowed ${styles.className}`}>
      {children}
    </button>
  );
}

function StatusCard({ title, ok, detail }: { title: string; ok: boolean; detail: string }) {
  return (
    <div className="rounded-lg border border-gs-border bg-gs-card px-5 py-4">
      <div className="flex items-center gap-2 mb-2">
        <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-gs-green shadow-[0_0_6px_#33aa55]" : "bg-gs-red"}`} />
        <span className="text-xs font-heading tracking-wide text-gs-parch">{title}</span>
        <span className={`ml-auto text-[9px] uppercase tracking-widest font-heading ${ok ? "text-gs-green" : "text-gs-red"}`}>{ok ? "ok" : "unavailable"}</span>
      </div>
      <p className="truncate text-[10px] text-gs-dim font-code">{detail}</p>
    </div>
  );
}

const inputCls = "rounded border border-gs-border bg-gs-bg px-2 py-1.5 text-xs text-gs-parch outline-none focus:border-gs-gold transition-colors";

export function AssetsPage() {
  const { isAdmin } = useAuth();
  const [bridge, setBridge] = useState<BridgeStatus | null>(null);
  const [r2, setR2] = useState<R2BucketInfo | null>(null);
  const [rows, setRows] = useState<AssetRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const [source, setSource] = useState<"all" | "gcs" | "r2">("all");
  const [uploadKey, setUploadKey] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewing, setPreviewing] = useState<AssetRow | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; row: AssetRow } | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  function openContextMenu(e: MouseEvent<HTMLTableRowElement>, row: AssetRow): void {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, row });
  }

  async function handleConvert(row: AssetRow): Promise<void> {
    if (!isAdmin) return;
    setConvertingId(row.id);
    setError(null);
    setNotice(`Converting ${row.path} to GLB…`);
    try {
      const res = await adminFetch<ConvertResponse>(`/assets/${encodeURIComponent(row.id)}/convert`, { method: "POST", body: JSON.stringify({}) });
      if (res.ok) {
        const sec = res.durationMs ? (res.durationMs / 1000).toFixed(1) : "?";
        setNotice(`Converted → ${res.targetPath} (${fmtBytes(res.sizeBytes ?? 0)} in ${sec}s)` + (res.warnings ? " · with warnings" : ""));
      } else {
        setError(res.warning ?? res.error ?? "conversion failed");
      }
      await refresh();
    } catch (err) { setError((err as Error).message); }
    finally { setConvertingId(null); }
  }

  async function refresh(): Promise<void> {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      if (tag) params.set("tag", tag);
      if (source !== "all") params.set("source", source);
      params.set("limit", "100");
      const data = await adminFetch<ListResponse>(`/assets?${params.toString()}`);
      setRows(data.rows ?? []); setTotal(data.total ?? 0);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    void (async () => {
      try { setBridge(await adminFetch<BridgeStatus>("/assets/bridge/status")); }
      catch (err) { setBridge({ available: false, reason: err instanceof Error ? err.message : String(err) }); }
      try { setR2(await adminFetch<R2BucketInfo>("/assets/storage/r2/buckets")); }
      catch (err) { setR2({ available: false, reason: err instanceof Error ? err.message : String(err) }); }
      void refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleUpload(): Promise<void> {
    if (!isAdmin || !uploadFile) { setError("Select a file first."); return; }
    const key = (uploadKey || uploadFile.name).trim();
    if (!key) { setError("Object key is required."); return; }
    setUploading(true); setError(null); setNotice(null);
    try {
      const presign = await adminFetch<UploadResponse>("/assets/upload", { method: "POST", body: JSON.stringify({ key, contentType: uploadFile.type || "application/octet-stream" }) });
      const putRes = await fetch(presign.url, { method: "PUT", headers: presign.headers, body: uploadFile });
      if (!putRes.ok) throw new Error(`R2 PUT failed: ${putRes.status} ${putRes.statusText}`);
      await adminFetch("/assets/upload/complete", { method: "POST", body: JSON.stringify({ id: presign.id }) });
      setNotice(`Uploaded ${key} (${fmtBytes(uploadFile.size)})`);
      setUploadKey(""); setUploadFile(null);
      void refresh();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setUploading(false); }
  }

  async function handleDelete(id: string): Promise<void> {
    if (!isAdmin) return;
    if (!window.confirm(`Delete asset "${id}"? Object stays in R2.`)) return;
    try {
      await adminFetch(`/assets/${encodeURIComponent(id)}`, { method: "DELETE" });
      setNotice(`Deleted ${id}`);
      void refresh();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0] ?? null;
    setUploadFile(file);
    if (file && !uploadKey) setUploadKey(file.name);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-6 py-6">
      <div className="flex items-baseline justify-between mb-2">
        <h1 className="text-xl font-heading font-bold tracking-widest text-gs-parch">Assets</h1>
        {!isAdmin && <span className="text-[10px] text-gs-dim uppercase tracking-widest font-heading">Read-only view</span>}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <StatusCard title="Catalog (D1)" ok={bridge?.available ?? false}
          detail={bridge?.available ? `account ${bridge.d1?.accountId ?? "?"} / db ${bridge.d1?.databaseId ?? "?"}` : (bridge?.reason ?? "checking…")} />
        <StatusCard title="R2 Storage" ok={r2?.available ?? false}
          detail={r2?.available ? `assets=${r2.buckets?.assets ?? "—"}  objectstore=${r2.buckets?.objectstore ?? "—"}` : (r2?.reason ?? "checking…")} />
      </div>

      {/* Upload — admin only */}
      {isAdmin && (
        <div className="rounded-lg border border-gs-border bg-gs-card p-5">
          <h3 className="text-xs font-heading uppercase tracking-widest text-gs-gold-dim mb-1">Upload to R2</h3>
          <p className="text-[10px] text-gs-silent mb-3 font-code">
            Suggested: <span className="text-gs-dim">models/{"{kind}/{prefab_id}"}/model.glb</span> · <span className="text-gs-dim">textures/{"{prefab_id}"}/diffuse.png</span>
          </p>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <input type="file" onChange={handleFileChange}
              className="block w-full text-xs text-gs-dim file:mr-3 file:rounded file:border-0 file:bg-gs-muted file:px-3 file:py-1.5 file:text-[10px] file:font-heading file:uppercase file:tracking-wide file:text-gs-parch hover:file:bg-gs-surface" />
            <input value={uploadKey} onChange={(e) => setUploadKey(e.target.value)}
              placeholder="object key (e.g. models/monster/clown/model.glb)"
              className={`${inputCls} w-full`} />
            <button type="button" onClick={handleUpload} disabled={uploading || !uploadFile}
              className="rounded px-3 py-1.5 text-[10px] font-heading uppercase tracking-widest text-black disabled:opacity-40 transition-all hover:brightness-110"
              style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
              {uploading ? "Uploading…" : "Upload"}
            </button>
          </div>
        </div>
      )}

      {/* Catalog */}
      <div className="rounded-lg border border-gs-border bg-gs-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-gs-border px-5 py-3">
          <h3 className="text-xs font-heading uppercase tracking-widest text-gs-gold-dim">
            Catalog · <span className="text-gs-parch">{total.toLocaleString()}</span> rows
          </h3>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="search path" className={`${inputCls} w-40`} />
            <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="tag" className={`${inputCls} w-24`} />
            <select value={source} onChange={(e) => setSource(e.target.value as "all" | "gcs" | "r2")} className={inputCls}>
              <option value="all">all sources</option>
              <option value="r2">r2</option>
              <option value="gcs">gcs</option>
            </select>
            <GoldButton variant="ghost" onClick={() => void refresh()}>Refresh</GoldButton>
          </div>
        </div>

        {error && <p className="mx-5 my-3 rounded border border-gs-red/40 bg-red-950/20 px-3 py-2 text-xs text-gs-red">{error}</p>}
        {notice && <p className="mx-5 my-3 rounded border border-gs-gold/30 bg-gs-muted px-3 py-2 text-xs text-gs-gold-dim">{notice}</p>}

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-gs-border">
              <tr>
                {["Path", "Source", "Type", "Size", "Updated", "Actions"].map((h, i) => (
                  <th key={h} className={`px-4 py-2.5 text-[9px] font-heading uppercase tracking-[0.15em] text-gs-silent ${i === 5 ? "text-right" : "text-left"}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-gs-dim font-heading">Loading…</td></tr>}
              {!loading && rows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-gs-silent">No assets cataloged.</td></tr>}
              {rows.map((row) => (
                <tr key={row.id} onContextMenu={(e) => openContextMenu(e, row)}
                  className={`border-t border-gs-border/50 transition hover:bg-gs-surface/40 ${convertingId === row.id ? "bg-gs-muted" : ""}`}>
                  <td className="px-4 py-2 font-code text-[10px]">
                    {row.public_url ? (
                      <a href={row.public_url} target="_blank" rel="noreferrer" className="text-gs-gold hover:text-gs-gold-light hover:underline">{row.path}</a>
                    ) : <span className="text-gs-dim">{row.path}</span>}
                    {convertingId === row.id && <span className="ml-2 text-[9px] text-gs-gold animate-pulse">converting…</span>}
                  </td>
                  <td className="px-4 py-2 text-[10px] text-gs-dim">{row.source ?? "—"}</td>
                  <td className="px-4 py-2 text-[10px] text-gs-dim">{row.content_type ?? "—"}</td>
                  <td className="px-4 py-2 text-[10px] text-gs-dim">{fmtBytes(row.size_bytes)}</td>
                  <td className="px-4 py-2 text-[10px] text-gs-dim">{fmtDate(row.updated_at)}</td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button type="button" onClick={() => setPreviewing(row)} disabled={!row.public_url}
                        className="rounded border border-gs-border px-2 py-0.5 text-[10px] text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch disabled:opacity-30 disabled:cursor-not-allowed transition">
                        Preview
                      </button>
                      {isAdmin && (
                        <button type="button" onClick={() => handleDelete(row.id)}
                          className="rounded border border-gs-red/50 px-2 py-0.5 text-[10px] text-gs-red hover:bg-red-950/20 transition">
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {previewing?.public_url && (
        <AssetViewerModal url={previewing.public_url} filename={previewing.path.split("/").pop() ?? previewing.path} title={previewing.path} onClose={() => setPreviewing(null)} />
      )}

      {menu && (
        <ContextMenu x={menu.x} y={menu.y}
          title={<span className="font-code normal-case">{menu.row.path.split("/").pop()}</span>}
          items={buildAssetMenu(menu.row, {
            onPreview: (row) => setPreviewing(row),
            onConvert: (row) => void handleConvert(row),
            onCopyPath: (row) => void navigator.clipboard.writeText(row.path),
            onCopyUrl: (row) => row.public_url ? void navigator.clipboard.writeText(row.public_url) : undefined,
            onDelete: (row) => void handleDelete(row.id),
            convertingId, isAdmin,
          })}
          onClose={() => setMenu(null)} />
      )}
    </div>
  );
}

interface AssetMenuHandlers {
  onPreview: (row: AssetRow) => void;
  onConvert: (row: AssetRow) => void;
  onCopyPath: (row: AssetRow) => void;
  onCopyUrl: (row: AssetRow) => void;
  onDelete: (row: AssetRow) => void;
  convertingId: string | null;
  isAdmin: boolean;
}

function buildAssetMenu(row: AssetRow, h: AssetMenuHandlers): ContextMenuItem[] {
  const ext = extOf(row.path);
  const isSourceMesh = CONVERTIBLE_EXTS.has(ext);
  const targetGlb = isSourceMesh ? withGlb(row.path) : null;
  const isConverting = h.convertingId === row.id;
  return [
    { label: "Preview", hint: row.public_url ? undefined : "no public URL", disabled: !row.public_url, onSelect: () => h.onPreview(row) },
    { label: isConverting ? "Converting…" : "Convert to GLB (game-ready)", hint: isSourceMesh ? `→ ${targetGlb}` : `not a convertible format (.${ext || "?"})`, disabled: !isSourceMesh || isConverting || !row.r2_key || !h.isAdmin, onSelect: () => h.onConvert(row) },
    { label: "Copy path", hint: row.path, onSelect: () => h.onCopyPath(row) },
    { label: "Copy public URL", hint: row.public_url ?? "no public URL", disabled: !row.public_url, onSelect: () => h.onCopyUrl(row) },
    ...(h.isAdmin ? [{ label: "Delete from R2 + catalog", danger: true, onSelect: () => h.onDelete(row) }] : []),
  ];
}
