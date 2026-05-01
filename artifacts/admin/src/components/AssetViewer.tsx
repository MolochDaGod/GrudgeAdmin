/**
 * AssetViewer — inline 3D / image viewer with animation + VFX support.
 *
 * Supported formats:
 *   • GLB / GLTF — Three.js + OrbitControls + AnimationMixer + morph targets
 *   • Images       — <img>
 *   • Other        — download link only
 *
 * 3-D features:
 *   • Orbit controls (pan / zoom / rotate)
 *   • Wireframe, auto-rotate, grid, camera reset
 *   • Animation playback: clip selector, play/pause, speed (0.5× / 1× / 2×)
 *   • Morph-target (blend shape) sliders — VFX deformations
 *   • Particle mesh detection (THREE.Points rendered natively)
 *
 * Export buttons (3-D assets):
 *   • Download GLB  — original binary from R2 (includes animations & VFX)
 *   • Export OBJ    — current scene pose via OBJExporter
 *   • Export GLTF   — scene + animations via GLTFExporter (JSON)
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
function fmtTime(secs: number): string {
  const s = Math.floor(secs);
  const ms = Math.floor((secs - s) * 10);
  return `${s}.${ms}s`;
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

/* ── morph-target mesh descriptor ── */
interface MorphMeshInfo {
  mesh: THREE.Mesh;
  name: string;
  targetNames: string[];
}

/* ── gizmo: draws XYZ orientation axes onto a 2D canvas overlay ── */
function drawGizmo(canvas: HTMLCanvasElement, camera: THREE.Camera): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const s = canvas.width;
  ctx.clearRect(0, 0, s, s);

  // Dark translucent background circle
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 1, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(10,10,20,0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const len = s * 0.30;
  const cx = s / 2;
  const cy = s / 2;

  const AXES: { dir: THREE.Vector3; pos: string; neg: string; label: string }[] = [
    { dir: new THREE.Vector3(1, 0, 0), pos: "#f87171", neg: "#7f1d1d", label: "X" },
    { dir: new THREE.Vector3(0, 1, 0), pos: "#4ade80", neg: "#14532d", label: "Y" },
    { dir: new THREE.Vector3(0, 0, 1), pos: "#60a5fa", neg: "#1e3a8a", label: "Z" },
  ];

  const projected = AXES.map(({ dir, pos, neg, label }) => {
    const v = dir.clone().applyQuaternion(camera.quaternion);
    return { ex: v.x * len, ey: -v.y * len, z: v.z, pos, neg, label };
  });

  // Negative axes (drawn behind)
  const byZ = [...projected].sort((a, b) => a.z - b.z);
  for (const a of byZ) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - a.ex, cy - a.ey);
    ctx.strokeStyle = a.neg;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Positive axes (drawn front-to-back order reversed so front is on top)
  for (const a of [...byZ].reverse()) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + a.ex, cy + a.ey);
    ctx.strokeStyle = a.pos;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Dot at tip
    ctx.beginPath();
    ctx.arc(cx + a.ex, cy + a.ey, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = a.pos;
    ctx.fill();
    // Axis label
    ctx.font = "bold 8px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = a.pos;
    ctx.fillText(a.label, cx + a.ex * 1.5, cy + a.ey * 1.5);
  }

  // Center knot
  ctx.beginPath();
  ctx.arc(cx, cy, 2, 0, Math.PI * 2);
  ctx.fillStyle = "#aaaaaa";
  ctx.fill();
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
  const loadUrl = asset.serve_url ?? asset.public_url;
  const { public_url: url, path } = asset;
  const filename = baseNameOf(path);
  const mode = detectMode(filename);

  /* ── scene refs ── */
  const containerRef  = useRef<HTMLDivElement | null>(null);
  const sceneRef      = useRef<THREE.Scene | null>(null);
  const rootRef       = useRef<THREE.Object3D | null>(null);
  const controlsRef   = useRef<OrbitControls | null>(null);
  const mixerRef      = useRef<THREE.AnimationMixer | null>(null);
  const activeActRef  = useRef<THREE.AnimationAction | null>(null);
  const clockRef        = useRef<THREE.Clock>(new THREE.Clock(false));
  const animsRef        = useRef<THREE.AnimationClip[]>([]);
  const cameraRef       = useRef<THREE.PerspectiveCamera | null>(null);
  const gizmoCanvasRef  = useRef<HTMLCanvasElement | null>(null);
  const frameRafRef     = useRef<number>(0);
  const activeDurRef    = useRef<number>(0);

  /* ── view state ── */
  const [loading3d, setLoading3d]   = useState(mode === "gltf");
  const [loadErr,   setLoadErr]     = useState<string | null>(null);
  const [wireframe, setWireframe]   = useState(false);
  const [autoRotate,setAutoRotate]  = useState(false);
  const [showGrid,  setShowGrid]    = useState(true);
  const [showAnims, setShowAnims]   = useState(true);
  const [showMorphs,setShowMorphs]  = useState(false);
  const [showGizmo, setShowGizmo]   = useState(true);

  /* ── animation state ── */
  const [animClips,    setAnimClips]    = useState<THREE.AnimationClip[]>([]);
  const [activeClipIdx,setActiveClipIdx]= useState<number>(-1);
  const [animPlaying,  setAnimPlaying]  = useState(false);
  const [animSpeed,    setAnimSpeed]    = useState(1);
  const [animTime,     setAnimTime]     = useState(0);
  const [animDuration, setAnimDuration] = useState(0);

  /* ── morph / VFX state ── */
  const [morphMeshes, setMorphMeshes] = useState<MorphMeshInfo[]>([]);
  const [activeMorphMesh, setActiveMorphMesh] = useState(0);
  const [morphWeights, setMorphWeights] = useState<number[]>([]);

  /* ── scene stats (for metadata bar) ── */
  const [sceneStats, setSceneStats] = useState<{ anims: number; morphMeshes: number; particles: number } | null>(null);

  /* ── export state ── */
  const [exporting,  setExporting]  = useState<"glb" | "obj" | "gltf" | null>(null);
  const [exportErr,  setExportErr]  = useState<string | null>(null);

  /* ── reset on url change ── */
  useEffect(() => {
    setLoading3d(mode === "gltf");
    setLoadErr(null);
    setExportErr(null);
    setAnimClips([]);
    setActiveClipIdx(-1);
    setAnimPlaying(false);
    setAnimTime(0);
    setAnimDuration(0);
    setMorphMeshes([]);
    setActiveMorphMesh(0);
    setMorphWeights([]);
    setSceneStats(null);
    rootRef.current = null;
    mixerRef.current = null;
    activeActRef.current = null;
    animsRef.current = [];
    clockRef.current.stop();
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

  /* ── animation speed live-update ── */
  useEffect(() => {
    if (activeActRef.current) activeActRef.current.setEffectiveTimeScale(animSpeed);
  }, [animSpeed]);

  /* ── morph weight live-update ── */
  useEffect(() => {
    const info = morphMeshes[activeMorphMesh];
    if (!info) return;
    morphWeights.forEach((w, i) => {
      if (info.mesh.morphTargetInfluences) info.mesh.morphTargetInfluences[i] = w;
    });
  }, [morphWeights, morphMeshes, activeMorphMesh]);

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
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Needed for emissive / particle / additive VFX materials
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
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

    /* ── GLTF load ── */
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

        /* shadows + VFX material setup */
        let particleCount = 0;
        root.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            // Ensure emissive materials (VFX glows) are not clamped
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
                m.emissiveIntensity = Math.max(m.emissiveIntensity, 1);
              }
            }
          }
          if (o instanceof THREE.Points) {
            particleCount++;
            // Enable vertex colors / additive blending if present
            if (o.material instanceof THREE.PointsMaterial) {
              o.material.vertexColors = o.geometry.hasAttribute("color");
              o.material.sizeAttenuation = true;
            }
          }
        });

        scene.add(root);
        controls.target.set(root.position.x, root.position.y + 0.4, root.position.z);
        controls.update();

        /* ── animations ── */
        const clips = gltf.animations ?? [];
        animsRef.current = clips;
        setAnimClips(clips);

        if (clips.length > 0) {
          const mixer = new THREE.AnimationMixer(root);
          mixerRef.current = mixer;
          // Auto-play first clip
          const act = mixer.clipAction(clips[0]);
          act.setEffectiveTimeScale(animSpeed);
          act.play();
          activeActRef.current = act;
          activeDurRef.current = clips[0].duration;
          setActiveClipIdx(0);
          setAnimDuration(clips[0].duration);
          setAnimPlaying(true);
          clockRef.current.start();
        }

        /* ── morph targets ── */
        const mm: MorphMeshInfo[] = [];
        root.traverse((o) => {
          if (
            o instanceof THREE.Mesh &&
            o.morphTargetInfluences &&
            o.morphTargetInfluences.length > 0
          ) {
            const dict = o.morphTargetDictionary ?? {};
            const targetNames = Object.keys(dict).length > 0
              ? Object.entries(dict).sort((a, b) => a[1] - b[1]).map(([k]) => k)
              : o.morphTargetInfluences.map((_, i) => `Target ${i}`);
            mm.push({ mesh: o, name: o.name || `Mesh ${mm.length}`, targetNames });
          }
        });
        setMorphMeshes(mm);
        if (mm.length > 0) {
          setMorphWeights(mm[0].mesh.morphTargetInfluences?.map(() => 0) ?? []);
        }

        /* scene stats */
        setSceneStats({ anims: clips.length, morphMeshes: mm.length, particles: particleCount });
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
      const delta = clockRef.current.getDelta();
      if (mixerRef.current) mixerRef.current.update(delta);
      // Update animation time display
      if (activeActRef.current && activeDurRef.current > 0) {
        const t = activeActRef.current.time % activeDurRef.current;
        setAnimTime(t);
      }
      controls.update();
      renderer.render(scene, camera);
      // Update gizmo overlay
      const gc = gizmoCanvasRef.current;
      if (gc) drawGizmo(gc, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(frameRafRef.current);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      controlsRef.current = null;
      cameraRef.current = null;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      activeActRef.current = null;
      const root = rootRef.current;
      if (root) {
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
            (obj as THREE.Mesh).geometry?.dispose?.();
            const raw = (obj as THREE.Mesh).material;
            const mats: THREE.Material[] = Array.isArray(raw) ? raw : [raw as THREE.Material];
            for (const mat of mats) {
              if (!mat) continue;
              for (const key of Object.keys(mat)) {
                const v = (mat as unknown as Record<string, unknown>)[key];
                if (v instanceof THREE.Texture) v.dispose();
              }
              (mat as THREE.Material).dispose();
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

  /* ── frame asset: smoothly move camera to fit the loaded model ── */
  const handleFrameAsset = useCallback((): void => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const root = rootRef.current;
    if (!camera || !controls || !root) return;

    // Compute bounding sphere around the whole model
    const box = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    box.getCenter(center);
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);

    // Distance needed so the sphere fills ~70% of the view
    const fovRad = (camera.fov * Math.PI) / 180;
    const distance = (sphere.radius / Math.tan(fovRad / 2)) * 1.5;

    // Keep current viewing direction, adjust distance
    const dir = camera.position.clone().sub(controls.target).normalize();
    const endPos = center.clone().add(dir.multiplyScalar(distance));
    const startPos = camera.position.clone();
    const startTarget = controls.target.clone();

    const startTime = performance.now();
    const DURATION = 550;

    const animate = (now: number): void => {
      const t = Math.min((now - startTime) / DURATION, 1);
      const e = 1 - Math.pow(1 - t, 3); // cubic ease-out
      camera.position.lerpVectors(startPos, endPos, e);
      controls.target.lerpVectors(startTarget, center, e);
      controls.update();
      if (t < 1) {
        frameRafRef.current = requestAnimationFrame(animate);
      }
    };
    cancelAnimationFrame(frameRafRef.current);
    frameRafRef.current = requestAnimationFrame(animate);
  }, []);

  /* ── animation controls ── */
  const handlePlayClip = useCallback((idx: number) => {
    const mixer = mixerRef.current;
    const root = rootRef.current;
    const clips = animsRef.current;
    if (!mixer || !root || idx < 0 || idx >= clips.length) return;

    activeActRef.current?.stop();
    const act = mixer.clipAction(clips[idx]);
    act.setEffectiveTimeScale(animSpeed);
    act.play();
    activeActRef.current = act;
    activeDurRef.current = clips[idx].duration;
    setActiveClipIdx(idx);
    setAnimDuration(clips[idx].duration);
    setAnimPlaying(true);
    if (!clockRef.current.running) clockRef.current.start();
  }, [animSpeed]);

  const handleTogglePlay = useCallback(() => {
    const act = activeActRef.current;
    if (!act) return;
    if (animPlaying) {
      act.paused = true;
      setAnimPlaying(false);
    } else {
      act.paused = false;
      if (!clockRef.current.running) clockRef.current.start();
      setAnimPlaying(true);
    }
  }, [animPlaying]);

  const handleStopAnim = useCallback(() => {
    activeActRef.current?.stop();
    setAnimPlaying(false);
    setAnimTime(0);
  }, []);

  /* ── export: GLB (original from R2, includes all animations + VFX) ── */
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

  /* ── export: OBJ (current pose, no animations) ── */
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

  /* ── export: GLTF JSON (scene + all animation clips) ── */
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
      { binary: false, animations: animsRef.current },
    );
  }, [filename]);

  const is3d = mode === "gltf";
  const modelReady = is3d && !loading3d && !loadErr && !!rootRef.current;
  const hasAnims = animClips.length > 0;
  const hasMorphs = morphMeshes.length > 0;
  const currentMorphInfo = morphMeshes[activeMorphMesh] ?? null;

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
          <SaveBtn label="GLB" ext="glb" hint="Download original GLB (includes animations & VFX)"
            onClick={() => void handleDownloadGlb()}
            disabled={!is3d}
            loading={exporting === "glb"} />
          <SaveBtn label="OBJ" ext="obj" hint="Export current pose as Wavefront OBJ"
            onClick={handleExportObj}
            disabled={!modelReady}
            loading={exporting === "obj"} />
          <SaveBtn label="GLTF" ext="gltf" hint="Export scene + animations as GLTF JSON"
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
        {is3d && (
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

            {/* ── gizmo overlay (top-right corner) ── */}
            {!loading3d && !loadErr && showGizmo && (
              <canvas
                ref={gizmoCanvasRef}
                width={80}
                height={80}
                className="absolute top-3 right-3 pointer-events-none select-none"
                style={{ imageRendering: "crisp-edges" }}
                title="Camera orientation (X=red Y=green Z=blue)"
              />
            )}

            {/* ── bottom-left view controls ── */}
            {!loading3d && !loadErr && (
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 flex-wrap max-w-[calc(100%-6px)]">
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
                {modelReady && (
                  <ViewBtn onClick={handleFrameAsset} title="Frame — move camera to fit the asset in view">
                    Frame
                  </ViewBtn>
                )}
                <ViewBtn active={showGizmo} onClick={() => setShowGizmo((g) => !g)} title="Toggle orientation gizmo">
                  Gizmo
                </ViewBtn>
                {hasAnims && (
                  <ViewBtn active={showAnims} onClick={() => setShowAnims((a) => !a)} title="Toggle animation panel">
                    Anim
                  </ViewBtn>
                )}
                {hasMorphs && (
                  <ViewBtn active={showMorphs} onClick={() => setShowMorphs((m) => !m)} title="Toggle morph/VFX panel">
                    VFX
                  </ViewBtn>
                )}
              </div>
            )}

            {/* ── animation panel ── */}
            {modelReady && hasAnims && showAnims && (
              <div className="absolute bottom-12 left-3 right-3 max-w-sm rounded border border-gs-border bg-gs-panel/95 backdrop-blur-sm shadow-xl">
                {/* header */}
                <div className="flex items-center justify-between border-b border-gs-border px-3 py-1.5">
                  <span className="text-[9px] font-heading uppercase tracking-widest text-gs-gold">
                    Animations ({animClips.length})
                  </span>
                  <div className="flex items-center gap-2">
                    {/* speed */}
                    <div className="flex items-center gap-0.5">
                      {([0.5, 1, 2] as const).map((s) => (
                        <button key={s} type="button"
                          onClick={() => setAnimSpeed(s)}
                          className={`rounded px-1.5 py-0.5 text-[8px] font-heading transition ${animSpeed === s ? "bg-gs-muted text-gs-gold" : "text-gs-dim hover:text-gs-parch"}`}>
                          {s}×
                        </button>
                      ))}
                    </div>
                    {/* play/pause/stop */}
                    <button type="button" onClick={handleTogglePlay}
                      className="rounded border border-gs-border px-2 py-0.5 text-[9px] font-heading text-gs-parch hover:border-gs-gold hover:text-gs-gold transition">
                      {animPlaying ? "⏸" : "▶"}
                    </button>
                    <button type="button" onClick={handleStopAnim}
                      className="rounded border border-gs-border px-2 py-0.5 text-[9px] font-heading text-gs-dim hover:border-gs-gold hover:text-gs-parch transition">
                      ■
                    </button>
                  </div>
                </div>

                {/* clip list */}
                <div className="max-h-28 overflow-y-auto">
                  {animClips.map((clip, i) => (
                    <button key={clip.uuid} type="button"
                      onClick={() => handlePlayClip(i)}
                      className={`flex w-full items-center justify-between px-3 py-1 text-left text-[10px] transition hover:bg-gs-muted ${i === activeClipIdx ? "bg-gs-muted text-gs-gold" : "text-gs-dim"}`}>
                      <span className="truncate font-code">{clip.name || `Clip ${i + 1}`}</span>
                      <span className="ml-2 shrink-0 text-[8px] font-heading text-gs-silent">{fmtTime(clip.duration)}</span>
                    </button>
                  ))}
                </div>

                {/* progress bar */}
                {activeClipIdx >= 0 && animDuration > 0 && (
                  <div className="border-t border-gs-border px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-gs-muted">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-gs-gold transition-all"
                          style={{ width: `${(animTime / animDuration) * 100}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-[8px] font-code text-gs-silent">
                        {fmtTime(animTime)} / {fmtTime(animDuration)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── morph / VFX panel ── */}
            {modelReady && hasMorphs && showMorphs && (
              <div className="absolute bottom-12 right-3 w-60 rounded border border-gs-border bg-gs-panel/95 backdrop-blur-sm shadow-xl">
                <div className="flex items-center justify-between border-b border-gs-border px-3 py-1.5">
                  <span className="text-[9px] font-heading uppercase tracking-widest text-gs-gold">
                    VFX / Morph Targets
                  </span>
                  {morphMeshes.length > 1 && (
                    <select
                      value={activeMorphMesh}
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        setActiveMorphMesh(idx);
                        setMorphWeights(morphMeshes[idx].mesh.morphTargetInfluences?.map(() => 0) ?? []);
                      }}
                      className="rounded border border-gs-border bg-gs-bg px-1 py-0.5 text-[8px] font-code text-gs-parch">
                      {morphMeshes.map((m, i) => (
                        <option key={i} value={i}>{m.name}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="max-h-48 overflow-y-auto p-3 flex flex-col gap-2">
                  {currentMorphInfo?.targetNames.map((name, i) => (
                    <div key={i} className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-code text-gs-dim truncate">{name}</span>
                        <span className="ml-1 shrink-0 text-[8px] font-code text-gs-silent">
                          {((morphWeights[i] ?? 0) * 100).toFixed(0)}%
                        </span>
                      </div>
                      <input
                        type="range" min={0} max={1} step={0.01}
                        value={morphWeights[i] ?? 0}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setMorphWeights((prev) => {
                            const next = [...prev];
                            next[i] = val;
                            return next;
                          });
                        }}
                        className="h-1 w-full cursor-pointer accent-amber-400"
                      />
                    </div>
                  ))}
                  {/* reset button */}
                  <button type="button"
                    onClick={() => setMorphWeights(currentMorphInfo?.targetNames.map(() => 0) ?? [])}
                    className="mt-1 rounded border border-gs-border px-2 py-1 text-[9px] font-heading text-gs-dim hover:border-gs-gold hover:text-gs-parch transition">
                    Reset all
                  </button>
                </div>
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

        {/* No URL — shown for all modes including gltf */}
        {!loadUrl && !url && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center px-6">
            <svg className="h-10 w-10 opacity-20 text-gs-dim" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
            </svg>
            <div>
              <p className="text-xs font-heading tracking-wide text-gs-dim">Not available in R2</p>
              <p className="mt-1 text-[10px] text-gs-silent leading-relaxed">
                This asset is a legacy GCS record and has not been migrated to object storage.<br/>
                Re-upload the file to make it previewable.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── metadata bar ── */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-gs-border bg-gs-panel px-4 py-2 shrink-0">
        {[
          { label: "source",  value: asset.source ?? "—" },
          { label: "size",    value: fmtBytes(asset.size_bytes) },
          { label: "type",    value: asset.content_type ?? "—" },
          { label: "updated", value: asset.updated_at ? new Date(asset.updated_at).toLocaleDateString() : "—" },
          ...(sceneStats ? [
            { label: "animations",  value: sceneStats.anims > 0 ? String(sceneStats.anims) : "none" },
            { label: "morph targets", value: sceneStats.morphMeshes > 0 ? String(sceneStats.morphMeshes) + " mesh" : "none" },
            ...(sceneStats.particles > 0 ? [{ label: "particles", value: String(sceneStats.particles) + " emitter" }] : []),
          ] : []),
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
        <p className="mt-1 text-xs text-gs-silent">3-D models load with orbit controls, animation playback, and VFX morph sliders.</p>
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
