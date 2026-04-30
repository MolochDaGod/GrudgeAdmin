/**
 * AssetViewer — inline (non-modal) 3D / image viewer with export buttons.
 *
 * Supported formats:
 *   • GLB / GLTF — rendered with Three.js + OrbitControls
 *   • Images       — displayed with <img>
 *   • Other        — download link only
 *
 * Export buttons (3-D assets only):
 *   • Download GLB  — fetches the original URL and triggers browser download
 *   • Export OBJ    — converts the loaded scene via Three.js OBJExporter
 *   • Export GLTF   — converts the loaded scene via Three.js GLTFExporter (JSON)
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

/* ── types ── */
type RenderMode = "gltf" | "image" | "other";

function detectMode(filename: string): RenderMode {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  if (ext === "glb" || ext === "gltf") return "gltf";
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "avif", "bmp"].includes(ext)) return "image";
  return "other";
}

function baseNameOf(path: string): string {
  return path.split("/").pop() ?? path;
}
function stripExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}
function fmtBytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1048576 * 1024) return `${(n / 1048576).toFixed(2)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}

/* ── download helpers ── */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/* ── sub-components ── */
function ViewBtn({
  active, onClick, title, children,
}: { active?: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={title}
      className={`rounded px-2 py-1 text-[9px] font-heading uppercase tracking-widest transition ${active ? "bg-gs-muted text-gs-gold border border-gs-gold/40" : "border border-gs-border text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch"}`}>
      {children}
    </button>
  );
}

function SaveBtn({
  onClick, disabled, loading, label, hint, ext,
}: { onClick: () => void; disabled?: boolean; loading?: boolean; label: string; hint: string; ext: string; }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || loading}
      title={hint}
      className="group relative flex items-center gap-1.5 rounded border border-gs-border bg-gs-panel px-2.5 py-1.5 text-[10px] font-heading uppercase tracking-widest text-gs-parch transition hover:border-gs-gold hover:text-gs-gold disabled:opacity-40 disabled:cursor-not-allowed">
      {loading ? (
        <span className="inline-block h-2.5 w-2.5 animate-spin rounded-full border border-gs-dim border-t-gs-gold" />
      ) : (
        <svg className="h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 2v9m0 0-3-3m3 3 3-3M2 13h12" />
        </svg>
      )}
      {label}
      <span className="rounded bg-gs-muted px-1 py-0.5 text-[8px] tracking-widest text-gs-dim group-hover:text-gs-gold-dim">.{ext}</span>
    </button>
  );
}

/* ── props ── */
export interface AssetInfo {
  id?: string;
  path: string;
  public_url: string | null;
  /** Server-proxied URL — bypasses CDN CORS restriction. Used for in-browser loading. */
  serve_url?: string | null;
  content_type?: string | null;
  size_bytes?: number | null;
  source?: string | null;
  updated_at?: number | null;
  tags?: string[];
}

export interface AssetViewerProps {
  asset: AssetInfo;
}

/* ══════════════════════════════════════════════════════════════════
   Main component
══════════════════════════════════════════════════════════════════ */
export function AssetViewer({ asset }: AssetViewerProps) {
  // Prefer serve_url for loading (avoids CDN CORS restriction).
  // Fall back to public_url if serve_url is not set.
  const loadUrl = asset.serve_url ?? asset.public_url;
  const { public_url: url, path } = asset;
  const filename = baseNameOf(path);
  const mode = detectMode(filename);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rootRef = useRef<THREE.Object3D | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [loading3d, setLoading3d] = useState(mode === "gltf");
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showGrid, setShowGrid] = useState(true);

  const [exporting, setExporting] = useState<"glb" | "obj" | "gltf" | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);

  /* ── reset on url change ── */
  useEffect(() => {
    setLoading3d(mode === "gltf");
    setLoadErr(null);
    setExportErr(null);
    rootRef.current = null;
  }, [loadUrl, mode]);

  /* ── wireframe toggle ── */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) { if (m) m.wireframe = wireframe; }
      }
    });
  }, [wireframe]);

  /* ── auto-rotate toggle ── */
  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  /* ── grid toggle ── */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.traverse((obj) => {
      if (obj instanceof THREE.GridHelper) obj.visible = showGrid;
    });
  }, [showGrid]);

  /* ── Three.js scene lifecycle ── */
  useEffect(() => {
    if (mode !== "gltf" || !loadUrl) return;
    const container = containerRef.current;
    if (!container) return;

    const w = container.clientWidth;
    const h = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0d15);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.01, 1000);
    camera.position.set(2, 1.5, 3);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    /* lighting */
    const ambient = new THREE.AmbientLight(0x3a3a5c, 0.8);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xfff5d0, 0x1a1a2e, 1.0);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0cc, 2.0);
    key.position.set(5, 8, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x8888ff, 0.4);
    fill.position.set(-5, 2, -4);
    scene.add(fill);

    /* grid */
    const grid = new THREE.GridHelper(12, 24, 0x2a2a3a, 0x1e1e28);
    (grid.material as THREE.Material).opacity = 0.6;
    (grid.material as THREE.Material).transparent = true;
    scene.add(grid);

    /* controls */
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 0.6, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.2;
    controlsRef.current = controls;

    let raf = 0;
    let disposed = false;

    const loader = new GLTFLoader();
    loader.load(
      loadUrl,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        rootRef.current = root;

        /* center + scale */
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const center = new THREE.Vector3();
        box.getCenter(center);
        const longest = Math.max(size.x, size.y, size.z) || 1;
        const s = 2 / longest;
        root.scale.setScalar(s);
        root.position.sub(center.multiplyScalar(s));
        root.position.y += (size.y * s) / 2;

        /* shadows on all meshes */
        root.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });

        scene.add(root);
        controls.target.set(root.position.x, root.position.y + 0.4, root.position.z);
        controls.update();
        setLoading3d(false);
      },
      undefined,
      (err) => {
        if (disposed) return;
        setLoadErr((err as Error).message ?? "Failed to load model");
        setLoading3d(false);
      },
    );

    const onResize = (): void => {
      if (!container) return;
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
    };
    window.addEventListener("resize", onResize);

    const tick = (): void => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      controlsRef.current = null;
      const root = rootRef.current;
      if (root) {
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose?.();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (!mat) continue;
              for (const key of Object.keys(mat) as Array<keyof typeof mat>) {
                const v = (mat as Record<string, unknown>)[key as string];
                if (v instanceof THREE.Texture) v.dispose();
              }
              mat.dispose?.();
            }
          }
        });
      }
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadUrl, mode]);

  /* ── reset camera ── */
  const handleResetCamera = useCallback((): void => {
    const controls = controlsRef.current;
    if (!controls) return;
    const root = rootRef.current;
    controls.target.set(root?.position.x ?? 0, (root?.position.y ?? 0) + 0.4, root?.position.z ?? 0);
    controls.object.position.set(2, 1.5, 3);
    controls.update();
  }, []);

  /* ── export: GLB (fetch & save original) ── */
  const handleDownloadGlb = useCallback(async (): Promise<void> => {
    const fetchUrl = loadUrl ?? url;
    if (!fetchUrl) return;
    setExporting("glb");
    setExportErr(null);
    try {
      const res = await fetch(fetchUrl);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const buf = await res.arrayBuffer();
      downloadBlob(new Blob([buf], { type: "model/gltf-binary" }), `${stripExt(filename)}.glb`);
    } catch (err) {
      setExportErr((err as Error).message);
    } finally {
      setExporting(null);
    }
  }, [loadUrl, url, filename]);

  /* ── export: OBJ ── */
  const handleExportObj = useCallback((): void => {
    const root = rootRef.current;
    if (!root) return;
    setExporting("obj");
    setExportErr(null);
    try {
      const exporter = new OBJExporter();
      const text = exporter.parse(root);
      downloadBlob(new Blob([text], { type: "text/plain" }), `${stripExt(filename)}.obj`);
    } catch (err) {
      setExportErr((err as Error).message);
    } finally {
      setExporting(null);
    }
  }, [filename]);

  /* ── export: GLTF JSON ── */
  const handleExportGltf = useCallback((): void => {
    const root = rootRef.current;
    if (!root) return;
    setExporting("gltf");
    setExportErr(null);
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        const str = JSON.stringify(result, null, 2);
        downloadBlob(new Blob([str], { type: "model/gltf+json" }), `${stripExt(filename)}.gltf`);
        setExporting(null);
      },
      (err) => {
        setExportErr((err as unknown as { message?: string }).message ?? "Export failed");
        setExporting(null);
      },
      { binary: false },
    );
  }, [filename]);

  const is3d = mode === "gltf";
  const modelReady = is3d && !loading3d && !loadErr && !!rootRef.current;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-gs-bg">
      {/* ── toolbar ── */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gs-border bg-gs-panel px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="min-w-0">
            <div className="truncate text-xs font-heading font-bold tracking-wide text-gs-parch" title={path}>{filename}</div>
            <div className="truncate text-[9px] font-code text-gs-silent" title={path}>{path}</div>
          </div>
          {url && (
            <a href={url} target="_blank" rel="noreferrer"
              className="ml-1 shrink-0 rounded border border-gs-border px-1.5 py-0.5 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition">
              Open ↗
            </a>
          )}
        </div>

        {/* save buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <SaveBtn label="GLB" ext="glb" hint="Download original as GLB"
            onClick={() => void handleDownloadGlb()}
            disabled={!url || !is3d}
            loading={exporting === "glb"} />
          <SaveBtn label="OBJ" ext="obj" hint="Export loaded scene as Wavefront OBJ"
            onClick={handleExportObj}
            disabled={!modelReady}
            loading={exporting === "obj"} />
          <SaveBtn label="GLTF" ext="gltf" hint="Export loaded scene as GLTF JSON"
            onClick={handleExportGltf}
            disabled={!modelReady}
            loading={exporting === "gltf"} />
        </div>
      </div>

      {exportErr && (
        <div className="mx-4 mt-2 shrink-0 rounded border border-gs-red/40 bg-red-950/20 px-3 py-1.5 text-[10px] text-gs-red">
          Export failed: {exportErr}
        </div>
      )}

      {/* ── main viewer area ── */}
      <div className="relative flex-1 overflow-hidden">
        {/* 3D canvas */}
        {is3d && url && (
          <>
            <div ref={containerRef} className="h-full w-full" />
            {loading3d && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gs-bg/80">
                <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-gs-gold border-t-transparent" />
                <p className="text-xs font-heading text-gs-dim">Loading model…</p>
              </div>
            )}
            {loadErr && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-red-950/30 p-8 text-center">
                <p className="text-sm font-heading text-gs-red">Failed to load</p>
                <p className="text-xs text-gs-dim font-code">{loadErr}</p>
                {url && (
                  <a href={url} target="_blank" rel="noreferrer"
                    className="mt-2 rounded border border-gs-border px-3 py-1.5 text-[10px] font-heading uppercase tracking-widest text-gs-parch hover:border-gs-gold transition">
                    Download instead
                  </a>
                )}
              </div>
            )}
            {/* 3D view controls — bottom left */}
            {!loading3d && !loadErr && (
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                <ViewBtn active={wireframe} onClick={() => setWireframe((w) => !w)} title="Toggle wireframe">
                  Wire
                </ViewBtn>
                <ViewBtn active={autoRotate} onClick={() => setAutoRotate((r) => !r)} title="Toggle auto-rotate">
                  Spin
                </ViewBtn>
                <ViewBtn active={showGrid} onClick={() => setShowGrid((g) => !g)} title="Toggle floor grid">
                  Grid
                </ViewBtn>
                <ViewBtn onClick={handleResetCamera} title="Reset camera position">
                  Reset
                </ViewBtn>
              </div>
            )}
          </>
        )}

        {/* Image viewer */}
        {mode === "image" && (loadUrl ?? url) && (
          <div className="flex h-full w-full items-center justify-center bg-[#0d0d15] p-6"
            style={{ backgroundImage: "radial-gradient(circle, #1a1a25 1px, transparent 1px)", backgroundSize: "20px 20px" }}>
            <img src={loadUrl ?? url ?? ""} alt={filename} className="max-h-full max-w-full object-contain rounded shadow-2xl" />
          </div>
        )}

        {/* Other / unsupported */}
        {mode === "other" && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center">
            <div className="rounded-full border border-gs-border bg-gs-card p-5">
              <svg className="h-8 w-8 text-gs-dim" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
              </svg>
            </div>
            <p className="text-xs text-gs-dim">No inline preview for <code className="font-code text-gs-parch">.{filename.split(".").pop()}</code> files.</p>
            {url && (
              <a href={url} download={filename} target="_blank" rel="noreferrer"
                className="rounded px-4 py-2 text-[10px] font-heading uppercase tracking-widest text-black transition hover:brightness-110"
                style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
                Download file
              </a>
            )}
          </div>
        )}

        {/* No URL */}
        {!url && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-xs text-gs-silent">No public URL available for this asset.</p>
            <p className="text-[10px] text-gs-silent">The object may not have a public CDN entry yet.</p>
          </div>
        )}
      </div>

      {/* ── metadata bar ── */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-gs-border bg-gs-panel px-4 py-2 shrink-0">
        {[
          { label: "source", value: asset.source ?? "—" },
          { label: "size", value: fmtBytes(asset.size_bytes) },
          { label: "type", value: asset.content_type ?? "—" },
          { label: "updated", value: asset.updated_at ? new Date(asset.updated_at).toLocaleDateString() : "—" },
          ...(asset.tags && asset.tags.length > 0 ? [{ label: "tags", value: asset.tags.join(", ") }] : []),
        ].map(({ label, value }) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <span className="text-[8px] font-heading uppercase tracking-widest text-gs-silent">{label}</span>
            <span className="text-[10px] font-code text-gs-dim">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Empty state ── */
export function AssetViewerEmpty() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 bg-gs-bg text-center">
      <div className="rounded-full border border-gs-border/60 bg-gs-panel p-6">
        <svg className="h-10 w-10 text-gs-border" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
        </svg>
      </div>
      <div>
        <p className="text-sm font-heading font-bold text-gs-parch">Select an asset</p>
        <p className="mt-1 text-xs text-gs-silent">Click any row to preview. 3-D models load with orbit controls.</p>
      </div>
      <div className="flex items-center gap-2 text-[9px] text-gs-silent">
        <span className="rounded border border-gs-border px-1.5 py-0.5 font-code">.glb</span>
        <span className="rounded border border-gs-border px-1.5 py-0.5 font-code">.gltf</span>
        <span className="rounded border border-gs-border px-1.5 py-0.5 font-code">.png</span>
        <span className="rounded border border-gs-border px-1.5 py-0.5 font-code">+ more</span>
      </div>
    </div>
  );
}
