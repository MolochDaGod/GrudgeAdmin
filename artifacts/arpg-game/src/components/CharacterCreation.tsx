import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CharacterConfig,
  Gender,
  GrudgeStats,
  SKIN_PRESETS,
  HAIR_COLOR_PRESETS,
  EYE_COLOR_PRESETS,
  FACE_SHAPES,
  HAIR_STYLES,
  BACKGROUNDS,
  STAT_META,
  STAT_TOTAL_POINTS,
  STAT_MIN,
  STAT_MAX,
  DEFAULT_STATS,
  STARTING_MODEL,
  DEFAULT_CHARACTER_CONFIG,
} from '../game/CharacterConfig';

type Tab = 'identity' | 'appearance' | 'hair' | 'stats' | 'background';

interface CharacterCreationProps {
  onComplete: (config: CharacterConfig) => void;
}

function hexToColor(hex: string): THREE.Color { return new THREE.Color(hex); }

function applyColorTints(scene: THREE.Group, skinColor: string, hairColor: string, eyeColor: string) {
  const skin = hexToColor(skinColor);
  const hair = hexToColor(hairColor);
  const eye  = hexToColor(eyeColor);
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh) && !(child instanceof THREE.SkinnedMesh)) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      const n = (mat.name || '').toLowerCase();
      if (n.includes('skin')) mat.color.copy(skin);
      else if (n.includes('hair') || n === 'eyebrows') mat.color.copy(hair);
      else if (n === 'eye') mat.color.copy(eye);
    }
  });
}

function upgradeMaterials(scene: THREE.Group) {
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh) && !(child instanceof THREE.SkinnedMesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) continue;
      mats[i] = new THREE.MeshStandardMaterial({
        color: (m as THREE.MeshBasicMaterial).color ?? new THREE.Color(1, 1, 1),
        name: m.name,
        roughness: 0.75,
        metalness: 0.05,
      });
    }
    child.material = Array.isArray(child.material) ? mats : mats[0];
  });
}

export const CharacterCreation: React.FC<CharacterCreationProps> = ({ onComplete }) => {
  const canvasRef     = useRef<HTMLCanvasElement>(null);
  const rendererRef   = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef      = useRef<THREE.Scene | null>(null);
  const cameraRef     = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef   = useRef<OrbitControls | null>(null);
  const rootGroupRef  = useRef<THREE.Group>(new THREE.Group());
  const charGroupRef  = useRef<THREE.Group | null>(null);
  const hairGroupRef  = useRef<THREE.Group | null>(null);
  const mixerRef      = useRef<THREE.AnimationMixer | null>(null);
  const frameRef      = useRef<number>(0);
  const clockRef      = useRef<THREE.Clock>(new THREE.Clock());
  const gltfLoaderRef = useRef<GLTFLoader>(new GLTFLoader());
  const configRef     = useRef<CharacterConfig>(DEFAULT_CHARACTER_CONFIG);

  const [config, setConfig]       = useState<CharacterConfig>({ ...DEFAULT_CHARACTER_CONFIG });
  const [activeTab, setActiveTab] = useState<Tab>('identity');
  const [loading3D, setLoading3D] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const [nameInput, setNameInput] = useState(DEFAULT_CHARACTER_CONFIG.name);

  useEffect(() => { configRef.current = config; }, [config]);

  const applyBodyScale = useCallback(() => {
    const rg = rootGroupRef.current;
    if (!rg) return;
    const { heightCm, build } = configRef.current;
    const yScale  = 0.88 + (heightCm - 155) / 45 * 0.24;
    const xzScale = 0.85 + (build / 100) * 0.30;
    rg.scale.set(xzScale, yScale, xzScale);
  }, []);

  const loadCharacterModel = useCallback((
    gender: Gender,
    hairPath: string,
    skinColor: string,
    hairColor: string,
    eyeColor: string,
  ) => {
    const scene     = sceneRef.current;
    const rootGroup = rootGroupRef.current;
    if (!scene) return;

    setLoading3D(true);
    if (mixerRef.current) { mixerRef.current.stopAllAction(); mixerRef.current = null; }
    rootGroup.clear();
    charGroupRef.current = null;
    hairGroupRef.current = null;

    const outfitPath = STARTING_MODEL[gender];

    gltfLoaderRef.current.load(outfitPath, (gltf) => {
      const group = gltf.scene as THREE.Group;
      upgradeMaterials(group);
      applyColorTints(group, skinColor, hairColor, eyeColor);

      const box    = new THREE.Box3().setFromObject(group);
      const size   = new THREE.Vector3(); box.getSize(size);
      const center = new THREE.Vector3(); box.getCenter(center);
      const scale  = 1.8 / size.y;
      group.scale.setScalar(scale);
      group.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

      rootGroup.add(group);
      charGroupRef.current = group;
      applyBodyScale();

      if (gltf.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(group);
        mixerRef.current = mixer;
        const idle = gltf.animations.find(a => a.name === 'Idle') ?? gltf.animations[0];
        mixer.clipAction(idle).play();
      }

      if (hairPath) {
        gltfLoaderRef.current.load(hairPath, (hairGltf) => {
          const hairGroup = hairGltf.scene as THREE.Group;
          upgradeMaterials(hairGroup);
          hairGroup.traverse((c) => {
            if (c instanceof THREE.Mesh || c instanceof THREE.SkinnedMesh) {
              const mats = Array.isArray(c.material) ? c.material : [c.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) m.color.copy(hexToColor(hairColor));
              }
            }
          });
          const hbox    = new THREE.Box3().setFromObject(hairGroup);
          const hcenter = new THREE.Vector3(); hbox.getCenter(hcenter);
          hairGroup.scale.setScalar(scale);
          hairGroup.position.set(-hcenter.x * scale, size.y * scale * 0.88, -hcenter.z * scale);
          rootGroup.add(hairGroup);
          hairGroupRef.current = hairGroup;
          setLoading3D(false);
        }, undefined, () => setLoading3D(false));
      } else {
        setLoading3D(false);
      }
    }, undefined, () => setLoading3D(false));
  }, [applyBodyScale]);

  useEffect(() => {
    if (!canvasRef.current) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      setLoading3D(false);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping      = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.add(rootGroupRef.current);

    try {
      const pmrem   = new THREE.PMREMGenerator(renderer);
      const envTex  = pmrem.fromScene(new RoomEnvironment()).texture;
      scene.environment = envTex;
      pmrem.dispose();
    } catch {}

    scene.add(new THREE.AmbientLight(0xffeedd, 0.6));
    const key = new THREE.DirectionalLight(0xfff5e0, 2.5); key.position.set(3, 8, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0x6090ff, 1.2); rim.position.set(-5, 4, -3); scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffd0a0, 0.8); fill.position.set(2, 1, -4); scene.add(fill);

    const w = canvasRef.current.clientWidth;
    const h = canvasRef.current.clientHeight;
    renderer.setSize(w, h, false);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 1.1, 3.8);
    camera.lookAt(0, 1.0, 0);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.minPolarAngle  = Math.PI * 0.15;
    controls.maxPolarAngle  = Math.PI * 0.75;
    controls.minDistance    = 2;
    controls.maxDistance    = 6;
    controls.enablePan      = false;
    controls.enableDamping  = true;
    controls.dampingFactor  = 0.08;
    controls.autoRotate     = false;
    controlsRef.current = controls;

    const tick = () => {
      frameRef.current = requestAnimationFrame(tick);
      const dt = clockRef.current.getDelta();
      mixerRef.current?.update(dt);
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    const handleResize = () => {
      if (!canvasRef.current || !renderer || !camera) return;
      const w2 = canvasRef.current.clientWidth;
      const h2 = canvasRef.current.clientHeight;
      renderer.setSize(w2, h2, false);
      camera.aspect = w2 / h2;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const hair = HAIR_STYLES.find(h => h.id === config.hairStyleId);
    loadCharacterModel(config.gender, hair?.gltfPath ?? '', config.skinColor, config.hairColor, config.eyeColor);
  }, [config.gender, config.hairStyleId, config.skinColor, config.hairColor, config.eyeColor, loadCharacterModel]);

  useEffect(() => {
    if (!charGroupRef.current) return;
    applyColorTints(charGroupRef.current, config.skinColor, config.hairColor, config.eyeColor);
    if (hairGroupRef.current) {
      hairGroupRef.current.traverse((c) => {
        if (c instanceof THREE.Mesh || c instanceof THREE.SkinnedMesh) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) m.color.copy(hexToColor(config.hairColor));
          }
        }
      });
    }
  }, [config.skinColor, config.hairColor, config.eyeColor]);

  useEffect(() => { applyBodyScale(); }, [config.heightCm, config.build, applyBodyScale]);

  const setGender = (g: Gender) => {
    setConfig(prev => ({ ...prev, gender: g }));
  };

  const adjustStat = (key: keyof GrudgeStats, delta: number) => {
    setConfig(prev => {
      const cur   = prev.stats[key];
      const newVal = cur + delta;
      if (newVal < STAT_MIN || newVal > STAT_MAX) return prev;
      const total = Object.values(prev.stats).reduce((s, v) => s + v, 0);
      if (delta > 0 && total >= STAT_TOTAL_POINTS) return prev;
      return { ...prev, stats: { ...prev.stats, [key]: newVal } };
    });
  };

  const resetStats = () => setConfig(prev => ({ ...prev, stats: { ...DEFAULT_STATS } }));

  const handleBeginSurvival = () => {
    onComplete({ ...config, name: nameInput.trim() || 'Survivor' });
  };

  const statTotal   = Object.values(config.stats).reduce((s, v) => s + v, 0);
  const statRemain  = STAT_TOTAL_POINTS - statTotal;

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'identity',   label: 'Identity',   icon: '👤' },
    { id: 'appearance', label: 'Appearance',  icon: '🎨' },
    { id: 'hair',       label: 'Hair',        icon: '✂️' },
    { id: 'stats',      label: 'Stats',       icon: '📊' },
    { id: 'background', label: 'Background',  icon: '🏷️' },
  ];

  const activeBg = BACKGROUNDS.find(b => b.id === config.backgroundId);

  return (
    <div style={{
      width: '100vw', height: '100vh', overflow: 'hidden',
      background: 'linear-gradient(135deg, #0a0e1a 0%, #0d1520 40%, #111827 100%)',
      display: 'flex', flexDirection: 'column',
      fontFamily: '"Rajdhani", "Segoe UI", sans-serif',
      color: '#e8d5b0',
    }}>
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 24px',
        background: 'rgba(0,0,0,0.55)',
        borderBottom: '1px solid rgba(180,130,60,0.3)',
        backdropFilter: 'blur(8px)',
        flexShrink: 0, zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 24, filter: 'drop-shadow(0 0 8px #ff6b35)' }}>⚔️</span>
          <div>
            <div style={{ fontSize: 20, fontWeight: 900, letterSpacing: '0.15em', color: '#ff8c42', textTransform: 'uppercase' }}>
              Grudge Nexus
            </div>
            <div style={{ fontSize: 10, letterSpacing: '0.3em', color: '#8899aa', textTransform: 'uppercase' }}>
              Character Creation
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#e8d5b0' }}>{nameInput || 'Survivor'}</div>
            <div style={{ fontSize: 10, color: '#8899aa' }}>
              {config.gender === 'female' ? '♀ ' : '♂ '}
              {activeBg?.label ?? 'No Background'} · {heightLabel(config.heightCm)} · {buildLabel(config.build)}
            </div>
          </div>
          <button
            onClick={handleBeginSurvival}
            style={{
              background: 'linear-gradient(135deg, #c47a2a, #e8a030)',
              color: '#1a0e04', border: 'none', borderRadius: 6,
              padding: '9px 24px', fontSize: 13, fontWeight: 800,
              letterSpacing: '0.12em', textTransform: 'uppercase', cursor: 'pointer',
              boxShadow: '0 0 18px rgba(200,120,30,0.4)',
            }}
          >
            ▶ Begin Survival
          </button>
        </div>
      </header>

      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <aside style={{
          width: 340, flexShrink: 0,
          display: 'flex', flexDirection: 'column',
          background: 'rgba(8,12,20,0.85)',
          borderRight: '1px solid rgba(180,130,60,0.2)',
          backdropFilter: 'blur(12px)', overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', borderBottom: '1px solid rgba(180,130,60,0.2)', flexShrink: 0 }}>
            {tabs.map(t => (
              <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
                flex: 1, padding: '8px 2px',
                background: activeTab === t.id
                  ? 'linear-gradient(180deg,rgba(200,120,40,0.25) 0%,rgba(200,120,40,0.08) 100%)'
                  : 'transparent',
                border: 'none',
                borderBottom: activeTab === t.id ? '2px solid #c87820' : '2px solid transparent',
                color: activeTab === t.id ? '#e8a030' : '#6677aa',
                cursor: 'pointer', fontSize: 9, fontWeight: 700,
                letterSpacing: '0.04em', textTransform: 'uppercase',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
              }}>
                <span style={{ fontSize: 14 }}>{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
            {activeTab === 'identity' && (
              <IdentityTab
                gender={config.gender}
                nameInput={nameInput}
                onGenderChange={setGender}
                onNameChange={setNameInput}
              />
            )}
            {activeTab === 'appearance' && (
              <AppearanceTab
                skinColor={config.skinColor}
                hairColor={config.hairColor}
                eyeColor={config.eyeColor}
                faceShape={config.faceShape}
                heightCm={config.heightCm}
                build={config.build}
                onSkinChange={c => setConfig(p => ({ ...p, skinColor: c }))}
                onHairChange={c => setConfig(p => ({ ...p, hairColor: c }))}
                onEyeChange={c => setConfig(p => ({ ...p, eyeColor: c }))}
                onFaceShapeChange={f => setConfig(p => ({ ...p, faceShape: f }))}
                onHeightChange={v => setConfig(p => ({ ...p, heightCm: v }))}
                onBuildChange={v => setConfig(p => ({ ...p, build: v }))}
              />
            )}
            {activeTab === 'hair' && (
              <HairTab
                styles={HAIR_STYLES}
                selectedId={config.hairStyleId}
                onChange={id => setConfig(p => ({ ...p, hairStyleId: id }))}
              />
            )}
            {activeTab === 'stats' && (
              <StatsTab
                stats={config.stats}
                remaining={statRemain}
                onAdjust={adjustStat}
                onReset={resetStats}
              />
            )}
            {activeTab === 'background' && (
              <BackgroundTab
                selectedId={config.backgroundId}
                onChange={id => setConfig(p => ({ ...p, backgroundId: id }))}
              />
            )}
          </div>
        </aside>

        <main style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%', display: webglFailed ? 'none' : 'block' }}
          />

          {webglFailed && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 16,
            }}>
              <CharacterSilhouette skinColor={config.skinColor} hairColor={config.hairColor} gender={config.gender} />
              <div style={{ fontSize: 11, color: '#556677', letterSpacing: '0.1em' }}>
                {config.gender === 'female' ? '♀' : '♂'} · Basic Outfit (Pants + Shirt)
              </div>
            </div>
          )}

          {loading3D && !webglFailed && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              background: 'rgba(8,12,20,0.6)', backdropFilter: 'blur(4px)',
              gap: 10, pointerEvents: 'none',
            }}>
              <div style={{
                width: 36, height: 36, border: '3px solid rgba(200,120,40,0.2)',
                borderTop: '3px solid #c87820', borderRadius: '50%',
                animation: 'spin 0.9s linear infinite',
              }} />
              <div style={{ fontSize: 12, color: '#c87820', letterSpacing: '0.2em', textTransform: 'uppercase' }}>
                Loading
              </div>
            </div>
          )}

          {!webglFailed && (
            <div style={{
              position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
              background: 'rgba(8,12,20,0.7)', border: '1px solid rgba(180,130,60,0.18)',
              borderRadius: 6, padding: '6px 16px',
              fontSize: 11, color: '#6677aa', letterSpacing: '0.1em', backdropFilter: 'blur(6px)',
              pointerEvents: 'none',
            }}>
              Drag to rotate · Scroll to zoom
            </div>
          )}

          <div style={{
            position: 'absolute', top: 14, right: 14,
            background: 'rgba(8,12,20,0.8)', border: '1px solid rgba(180,130,60,0.25)',
            borderRadius: 8, padding: '10px 14px', backdropFilter: 'blur(8px)', minWidth: 170,
          }}>
            <div style={{ fontSize: 9, color: '#556677', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 6 }}>Stat Summary</div>
            {STAT_META.map(sm => (
              <div key={sm.key} style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: sm.color, flexShrink: 0 }} />
                <div style={{ fontSize: 10, color: '#8899aa', width: 28 }}>{sm.abbr}</div>
                <div style={{ flex: 1, display: 'flex', gap: 2 }}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} style={{
                      flex: 1, height: 4, borderRadius: 2,
                      background: i < config.stats[sm.key] ? sm.color : 'rgba(255,255,255,0.07)',
                    }} />
                  ))}
                </div>
                <div style={{ fontSize: 10, color: sm.color, width: 14, textAlign: 'right' }}>{config.stats[sm.key]}</div>
              </div>
            ))}
            <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px solid rgba(180,130,60,0.15)', fontSize: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#8899aa' }}>Points left</span>
                <span style={{ color: statRemain > 0 ? '#e8a030' : '#4caf50', fontWeight: 700 }}>{statRemain} / {STAT_TOTAL_POINTS}</span>
              </div>
            </div>
          </div>
        </main>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: rgba(255,255,255,0.03); }
        ::-webkit-scrollbar-thumb { background: rgba(200,120,40,0.4); border-radius: 2px; }
      `}</style>
    </div>
  );
};

function heightLabel(cm: number): string { return `${cm} cm`; }
function buildLabel(b: number): string {
  if (b < 20) return 'Slim';
  if (b < 45) return 'Lean';
  if (b < 65) return 'Athletic';
  if (b < 82) return 'Stocky';
  return 'Heavy';
}

const IdentityTab: React.FC<{
  gender: Gender; nameInput: string;
  onGenderChange: (g: Gender) => void;
  onNameChange: (v: string) => void;
}> = ({ gender, nameInput, onGenderChange, onNameChange }) => (
  <div>
    <SectionLabel>Name</SectionLabel>
    <div style={{
      background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(180,130,60,0.3)',
      borderRadius: 7, padding: 4, marginBottom: 18,
    }}>
      <input
        type="text" value={nameInput}
        onChange={e => onNameChange(e.target.value.slice(0, 24))}
        maxLength={24} placeholder="Enter your name..."
        style={{
          width: '100%', background: 'transparent', border: 'none', outline: 'none',
          color: '#e8d5b0', fontSize: 17, fontWeight: 700, padding: '8px 10px',
          fontFamily: 'inherit', letterSpacing: '0.05em', boxSizing: 'border-box',
        }}
      />
    </div>
    <div style={{ fontSize: 10, color: '#556677', marginBottom: 20 }}>{nameInput.length}/24 characters</div>

    <SectionLabel>Gender</SectionLabel>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
      {(['female', 'male'] as Gender[]).map(g => (
        <button key={g} onClick={() => onGenderChange(g)} style={{
          padding: '18px 10px',
          background: gender === g
            ? 'linear-gradient(135deg,rgba(200,120,40,0.35),rgba(200,120,40,0.15))'
            : 'rgba(255,255,255,0.04)',
          border: gender === g ? '2px solid #c87820' : '2px solid rgba(255,255,255,0.08)',
          borderRadius: 9, color: gender === g ? '#e8a030' : '#8899aa', cursor: 'pointer',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
          transition: 'all 0.15s ease',
        }}>
          <span style={{ fontSize: 28 }}>{g === 'female' ? '♀' : '♂'}</span>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'capitalize' }}>{g}</span>
        </button>
      ))}
    </div>

    <SectionLabel>Starting Gear</SectionLabel>
    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 7, padding: 10, marginBottom: 4 }}>
      {['Basic Shirt', 'Basic Pants'].map(item => (
        <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#8899aa', flexShrink: 0 }} />
          <span style={{ fontSize: 12, color: '#8899aa' }}>{item}</span>
          <span style={{ marginLeft: 'auto', fontSize: 10, color: '#556677', fontStyle: 'italic' }}>equipped</span>
        </div>
      ))}
      <div style={{ fontSize: 10, color: '#445566', marginTop: 6, lineHeight: 1.5 }}>
        Additional gear is found and equipped from your inventory in-game.
      </div>
    </div>
  </div>
);

const AppearanceTab: React.FC<{
  skinColor: string; hairColor: string; eyeColor: string;
  faceShape: string; heightCm: number; build: number;
  onSkinChange: (c: string) => void;
  onHairChange: (c: string) => void;
  onEyeChange: (c: string) => void;
  onFaceShapeChange: (f: string) => void;
  onHeightChange: (v: number) => void;
  onBuildChange: (v: number) => void;
}> = ({ skinColor, hairColor, eyeColor, faceShape, heightCm, build,
        onSkinChange, onHairChange, onEyeChange, onFaceShapeChange, onHeightChange, onBuildChange }) => (
  <div>
    <SectionLabel>Face Shape</SectionLabel>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
      {FACE_SHAPES.map(f => (
        <button key={f.id} onClick={() => onFaceShapeChange(f.id)} style={{
          padding: '5px 10px', fontSize: 11, fontWeight: 600,
          background: faceShape === f.id ? 'rgba(200,120,40,0.3)' : 'rgba(255,255,255,0.04)',
          border: faceShape === f.id ? '1px solid #c87820' : '1px solid rgba(255,255,255,0.08)',
          borderRadius: 5, color: faceShape === f.id ? '#e8a030' : '#8899aa',
          cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.05em',
        }}>
          {f.label}
        </button>
      ))}
    </div>

    <SectionLabel>Height</SectionLabel>
    <BodySlider
      value={heightCm} min={155} max={200}
      label={`${heightCm} cm`}
      onChange={onHeightChange}
    />
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#445566', marginBottom: 16, marginTop: 2 }}>
      <span>155 cm</span><span>200 cm</span>
    </div>

    <SectionLabel>Body Build</SectionLabel>
    <BodySlider
      value={build} min={0} max={100}
      label={buildLabel(build)}
      onChange={onBuildChange}
    />
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#445566', marginBottom: 16, marginTop: 2 }}>
      <span>Slim</span><span>Heavy</span>
    </div>

    <SectionLabel>Skin Tone</SectionLabel>
    <ColorSwatches presets={SKIN_PRESETS} selected={skinColor} onChange={onSkinChange} />
    <div style={{ marginTop: 4, marginBottom: 14 }}>
      <CustomColorPicker label="Custom skin" value={skinColor} onChange={onSkinChange} />
    </div>

    <SectionLabel>Hair Color</SectionLabel>
    <ColorSwatches presets={HAIR_COLOR_PRESETS} selected={hairColor} onChange={onHairChange} />
    <div style={{ marginTop: 4, marginBottom: 14 }}>
      <CustomColorPicker label="Custom hair" value={hairColor} onChange={onHairChange} />
    </div>

    <SectionLabel>Eye Color</SectionLabel>
    <ColorSwatches presets={EYE_COLOR_PRESETS} selected={eyeColor} onChange={onEyeChange} />
    <div style={{ marginTop: 4, marginBottom: 4 }}>
      <CustomColorPicker label="Custom eyes" value={eyeColor} onChange={onEyeChange} />
    </div>
  </div>
);

const HairTab: React.FC<{
  styles: typeof HAIR_STYLES;
  selectedId: string;
  onChange: (id: string) => void;
}> = ({ styles, selectedId, onChange }) => (
  <div>
    <SectionLabel>Hairstyle</SectionLabel>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {styles.map(h => (
        <button key={h.id} onClick={() => onChange(h.id)} style={{
          padding: '12px 6px',
          background: selectedId === h.id
            ? 'linear-gradient(135deg,rgba(200,120,40,0.35),rgba(200,120,40,0.15))'
            : 'rgba(255,255,255,0.04)',
          border: selectedId === h.id ? '2px solid #c87820' : '2px solid rgba(255,255,255,0.08)',
          borderRadius: 8, color: selectedId === h.id ? '#e8a030' : '#8899aa',
          cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
          fontFamily: 'inherit',
        }}>
          <span style={{ fontSize: 20 }}>{getHairIcon(h.label)}</span>
          <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{h.label}</span>
        </button>
      ))}
    </div>
  </div>
);

const StatsTab: React.FC<{
  stats: GrudgeStats;
  remaining: number;
  onAdjust: (key: keyof GrudgeStats, delta: number) => void;
  onReset: () => void;
}> = ({ stats, remaining, onAdjust, onReset }) => (
  <div>
    <div style={{
      background: remaining > 0 ? 'rgba(200,120,40,0.1)' : 'rgba(76,175,80,0.1)',
      border: `1px solid ${remaining > 0 ? 'rgba(200,120,40,0.35)' : 'rgba(76,175,80,0.35)'}`,
      borderRadius: 7, padding: '8px 12px', marginBottom: 12,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    }}>
      <div>
        <div style={{ fontSize: 10, color: '#8899aa', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Points Remaining</div>
        <div style={{ fontSize: 18, fontWeight: 900, color: remaining > 0 ? '#e8a030' : '#4caf50' }}>
          {remaining} <span style={{ fontSize: 12, fontWeight: 400, color: '#667788' }}>/ {STAT_TOTAL_POINTS}</span>
        </div>
      </div>
      <button onClick={onReset} style={{
        padding: '5px 12px', fontSize: 10, fontWeight: 700,
        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 5, color: '#8899aa', cursor: 'pointer', fontFamily: 'inherit',
        letterSpacing: '0.08em', textTransform: 'uppercase',
      }}>
        Reset
      </button>
    </div>

    <div style={{ marginBottom: 6, fontSize: 10, color: '#445566', lineHeight: 1.5 }}>
      Distribute {STAT_TOTAL_POINTS} points across 8 stats. Min {STAT_MIN} · Max {STAT_MAX} per stat.
    </div>

    {STAT_META.map(sm => (
      <StatRow
        key={sm.key}
        meta={sm}
        value={stats[sm.key]}
        remaining={remaining}
        onAdjust={onAdjust}
      />
    ))}
  </div>
);

const StatRow: React.FC<{
  meta: typeof STAT_META[0];
  value: number;
  remaining: number;
  onAdjust: (key: keyof GrudgeStats, delta: number) => void;
}> = ({ meta, value, remaining, onAdjust }) => (
  <div style={{
    background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)',
    borderRadius: 7, padding: '8px 10px', marginBottom: 6,
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color, flexShrink: 0 }} />
      <span style={{ fontSize: 11, fontWeight: 800, color: meta.color, letterSpacing: '0.1em', width: 28 }}>{meta.abbr}</span>
      <span style={{ fontSize: 11, color: '#aabbcc', flex: 1 }}>{meta.label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button
          onClick={() => onAdjust(meta.key, -1)}
          disabled={value <= STAT_MIN}
          style={{
            width: 22, height: 22, borderRadius: 4, border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.05)', color: value <= STAT_MIN ? '#334455' : '#aabbcc',
            cursor: value <= STAT_MIN ? 'default' : 'pointer', fontSize: 14, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
          }}
        >−</button>
        <span style={{ fontSize: 14, fontWeight: 800, color: meta.color, width: 18, textAlign: 'center' }}>{value}</span>
        <button
          onClick={() => onAdjust(meta.key, +1)}
          disabled={value >= STAT_MAX || remaining <= 0}
          style={{
            width: 22, height: 22, borderRadius: 4, border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.05)',
            color: (value >= STAT_MAX || remaining <= 0) ? '#334455' : '#aabbcc',
            cursor: (value >= STAT_MAX || remaining <= 0) ? 'default' : 'pointer',
            fontSize: 14, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
          }}
        >+</button>
      </div>
    </div>
    <div style={{ display: 'flex', gap: 3, marginBottom: 3 }}>
      {Array.from({ length: STAT_MAX }).map((_, i) => (
        <div key={i} style={{
          flex: 1, height: 5, borderRadius: 3,
          background: i < value ? meta.color : 'rgba(255,255,255,0.07)',
          transition: 'background 0.1s ease',
        }} />
      ))}
    </div>
    <div style={{ fontSize: 10, color: '#445566', lineHeight: 1.4 }}>{meta.desc}</div>
  </div>
);

const BackgroundTab: React.FC<{
  selectedId: string;
  onChange: (id: string) => void;
}> = ({ selectedId, onChange }) => (
  <div>
    <div style={{ fontSize: 11, color: '#667788', marginBottom: 12, lineHeight: 1.6 }}>
      Your background shapes your history and starting proficiencies. Stats are allocated separately.
    </div>
    {BACKGROUNDS.map(bg => (
      <button key={bg.id} onClick={() => onChange(bg.id)} style={{
        width: '100%', textAlign: 'left', cursor: 'pointer', marginBottom: 8,
        background: selectedId === bg.id
          ? 'linear-gradient(135deg,rgba(200,120,40,0.2),rgba(200,120,40,0.07))'
          : 'rgba(255,255,255,0.03)',
        border: selectedId === bg.id ? '1px solid rgba(200,120,40,0.6)' : '1px solid rgba(255,255,255,0.07)',
        borderRadius: 8, padding: '10px 12px', fontFamily: 'inherit',
        transition: 'all 0.15s ease',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 18 }}>{bg.icon}</span>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: selectedId === bg.id ? '#e8a030' : '#aabbcc' }}>
              {bg.label}
            </div>
            <div style={{ fontSize: 10, color: '#c87820', letterSpacing: '0.08em' }}>{bg.emphasis}</div>
          </div>
        </div>
        <div style={{ fontSize: 11, color: '#778899', lineHeight: 1.5, marginBottom: 6 }}>
          {bg.description}
        </div>
        {selectedId === bg.id && (
          <div>
            <div style={{ fontSize: 9, color: '#556677', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 4 }}>
              Starting Proficiencies
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {bg.proficiencies.map(p => (
                <span key={p} style={{
                  padding: '2px 7px', borderRadius: 4, fontSize: 10, fontWeight: 600,
                  background: 'rgba(200,120,40,0.15)', border: '1px solid rgba(200,120,40,0.3)',
                  color: '#c87820',
                }}>{p}</span>
              ))}
            </div>
          </div>
        )}
      </button>
    ))}
  </div>
);

const BodySlider: React.FC<{
  value: number; min: number; max: number; label: string;
  onChange: (v: number) => void;
}> = ({ value, min, max, label, onChange }) => (
  <div style={{ marginBottom: 4 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
      <span style={{ fontSize: 11, color: '#aabbcc', fontWeight: 600 }}>{label}</span>
    </div>
    <input
      type="range" min={min} max={max} value={value}
      onChange={e => onChange(Number(e.target.value))}
      style={{ width: '100%', accentColor: '#c87820', cursor: 'pointer' }}
    />
  </div>
);

const ColorSwatches: React.FC<{
  presets: { id: string; label: string; hex: string }[];
  selected: string; onChange: (c: string) => void;
}> = ({ presets, selected, onChange }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 4 }}>
    {presets.map(p => (
      <button key={p.id} title={p.label} onClick={() => onChange(p.hex)} style={{
        width: 28, height: 28, borderRadius: 6, background: p.hex,
        border: selected === p.hex ? '2px solid #e8a030' : '2px solid rgba(255,255,255,0.1)',
        cursor: 'pointer',
        transform: selected === p.hex ? 'scale(1.2)' : 'scale(1)',
        transition: 'all 0.1s ease',
        boxShadow: selected === p.hex ? `0 0 10px ${p.hex}88` : 'none',
      }} />
    ))}
  </div>
);

const CustomColorPicker: React.FC<{ label: string; value: string; onChange: (c: string) => void }> = ({ label, value, onChange }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    <label style={{ fontSize: 10, color: '#6677aa', letterSpacing: '0.1em', textTransform: 'uppercase', flex: 1 }}>{label}</label>
    <input type="color" value={value} onChange={e => onChange(e.target.value)} style={{
      width: 34, height: 26, border: 'none', borderRadius: 4, cursor: 'pointer', background: 'none', padding: 0,
    }} />
    <div style={{ fontSize: 10, color: '#556677', fontFamily: 'monospace', width: 56 }}>{value}</div>
  </div>
);

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{
    fontSize: 9, fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#c87820',
    marginBottom: 9, marginTop: 4, display: 'flex', alignItems: 'center', gap: 7,
  }}>
    <div style={{ flex: 1, height: 1, background: 'rgba(200,120,40,0.3)' }} />
    {children}
    <div style={{ flex: 1, height: 1, background: 'rgba(200,120,40,0.3)' }} />
  </div>
);

function getHairIcon(label: string): string {
  const icons: Record<string, string> = {
    Bald: '🧑', Buzzed: '✂️', Parted: '💇', Buns: '🎀', Long: '💁', Short: '💆', Beard: '🧔',
  };
  return icons[label] ?? '💇';
}

const CharacterSilhouette: React.FC<{ skinColor: string; hairColor: string; gender: Gender }> = ({ skinColor, hairColor, gender }) => (
  <div style={{ position: 'relative', width: 200, height: 360, userSelect: 'none' }}>
    <svg viewBox="0 0 220 380" style={{ width: '100%', height: '100%', filter: 'drop-shadow(0 0 18px rgba(200,120,40,0.2))' }}>
      <ellipse cx="110" cy="60" rx={gender === 'female' ? 36 : 34} ry={gender === 'female' ? 42 : 40} fill={skinColor} />
      <ellipse cx="110" cy="32" rx={gender === 'female' ? 40 : 36} ry={gender === 'female' ? 28 : 20} fill={hairColor} />
      {gender === 'female' && (
        <>
          <path d="M74 50 Q68 100 72 120" stroke={hairColor} strokeWidth="12" fill="none" strokeLinecap="round" />
          <path d="M146 50 Q152 100 148 120" stroke={hairColor} strokeWidth="12" fill="none" strokeLinecap="round" />
        </>
      )}
      <rect x="100" y="96" width="20" height="18" rx="4" fill={skinColor} />
      {/* Shirt */}
      <path
        d={gender === 'female'
          ? 'M72 114 Q65 140 62 175 Q80 190 110 192 Q140 190 158 175 Q155 140 148 114 Q130 108 110 108 Q90 108 72 114Z'
          : 'M68 114 Q60 145 58 178 Q80 192 110 192 Q140 192 162 178 Q160 145 152 114 Q134 108 110 108 Q86 108 68 114Z'}
        fill="#2d3a2e"
      />
      {/* Pants */}
      <path d="M63 192 Q60 230 62 310 Q72 314 86 310 Q92 270 110 250 Q128 270 134 310 Q148 314 158 310 Q160 230 157 192Z" fill="#3a3020" />
      <rect x="62" y="186" width="96" height="12" rx="3" fill="#2a1a0a" />
      <rect x="105" y="184" width="10" height="16" rx="2" fill="#c87820" />
      <path d={gender === 'female' ? 'M72 118 Q55 150 54 200' : 'M68 118 Q50 155 48 205'} stroke="#2d3a2e" strokeWidth="22" strokeLinecap="round" fill="none" />
      <path d={gender === 'female' ? 'M148 118 Q165 150 166 200' : 'M152 118 Q170 155 172 205'} stroke="#2d3a2e" strokeWidth="22" strokeLinecap="round" fill="none" />
      <ellipse cx={gender === 'female' ? 54 : 48} cy="204" rx="12" ry="14" fill={skinColor} />
      <ellipse cx={gender === 'female' ? 166 : 172} cy="204" rx="12" ry="14" fill={skinColor} />
      <ellipse cx="70" cy="316" rx="18" ry="10" fill="#1a1208" />
      <ellipse cx="150" cy="316" rx="18" ry="10" fill="#1a1208" />
      <circle cx="98" cy="58" r="5" fill="#fff" />
      <circle cx="122" cy="58" r="5" fill="#fff" />
      <circle cx="99" cy="59" r="3" fill="#1a0a0a" />
      <circle cx="123" cy="59" r="3" fill="#1a0a0a" />
      <path d="M92 50 Q98 47 104 50" stroke={hairColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M116 50 Q122 47 128 50" stroke={hairColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  </div>
);
