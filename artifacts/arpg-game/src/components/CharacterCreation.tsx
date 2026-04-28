import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CharacterConfig,
  Gender,
  SKIN_PRESETS,
  HAIR_COLOR_PRESETS,
  EYE_COLOR_PRESETS,
  FEMALE_OUTFITS,
  MALE_OUTFITS,
  HAIR_STYLES,
  DEFAULT_CHARACTER_CONFIG,
  OutfitPreset,
  HairStyle,
} from '../game/CharacterConfig';

type Tab = 'gender' | 'outfit' | 'hair' | 'colors' | 'name';

interface CharacterCreationProps {
  onComplete: (config: CharacterConfig) => void;
}

function hexToColor(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

function applyColorTints(scene: THREE.Group, skinColor: string, hairColor: string, eyeColor: string) {
  const skin = hexToColor(skinColor);
  const hair = hexToColor(hairColor);
  const eye = hexToColor(eyeColor);

  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh) && !(child instanceof THREE.SkinnedMesh)) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      const n = (mat.name || '').toLowerCase();
      if (n.includes('skin')) {
        mat.color.copy(skin);
      } else if (n.includes('hair') || n === 'eyebrows') {
        mat.color.copy(hair);
      } else if (n === 'eye') {
        mat.color.copy(eye);
      }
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
      const std = new THREE.MeshStandardMaterial({
        color: (m as THREE.MeshBasicMaterial).color ?? new THREE.Color(1, 1, 1),
        name: m.name,
        roughness: 0.75,
        metalness: 0.05,
      });
      mats[i] = std;
    }
    child.material = Array.isArray(child.material) ? mats : mats[0];
  });
}

export const CharacterCreation: React.FC<CharacterCreationProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const charGroupRef = useRef<THREE.Group | null>(null);
  const hairGroupRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const frameRef = useRef<number>(0);
  const clockRef = useRef<THREE.Clock>(new THREE.Clock());
  const gltfLoaderRef = useRef<GLTFLoader>(new GLTFLoader());

  const [config, setConfig] = useState<CharacterConfig>({ ...DEFAULT_CHARACTER_CONFIG });
  const [activeTab, setActiveTab] = useState<Tab>('gender');
  const [loading3D, setLoading3D] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const [nameInput, setNameInput] = useState(DEFAULT_CHARACTER_CONFIG.name);

  const currentOutfits = config.gender === 'female' ? FEMALE_OUTFITS : MALE_OUTFITS;
  const currentOutfit = currentOutfits.find(o => o.id === config.outfitId) ?? currentOutfits[0];
  const availableHair = HAIR_STYLES.filter(h => h.gender === 'both' || h.gender === config.gender);

  const loadCharacterModel = useCallback((outfitPath: string, hairPath: string, skinColor: string, hairColor: string, eyeColor: string) => {
    if (!sceneRef.current) return;
    setLoading3D(true);

    if (charGroupRef.current) {
      sceneRef.current.remove(charGroupRef.current);
      charGroupRef.current = null;
    }
    if (hairGroupRef.current) {
      sceneRef.current.remove(hairGroupRef.current);
      hairGroupRef.current = null;
    }
    if (mixerRef.current) {
      mixerRef.current.stopAllAction();
      mixerRef.current = null;
    }

    gltfLoaderRef.current.load(outfitPath, (gltf) => {
      const group = gltf.scene;
      upgradeMaterials(group as THREE.Group);
      applyColorTints(group as THREE.Group, skinColor, hairColor, eyeColor);

      const box = new THREE.Box3().setFromObject(group);
      const size = new THREE.Vector3(); box.getSize(size);
      const center = new THREE.Vector3(); box.getCenter(center);
      const scale = 1.8 / size.y;
      group.scale.setScalar(scale);
      group.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

      sceneRef.current!.add(group);
      charGroupRef.current = group as THREE.Group;

      if (gltf.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(group);
        mixerRef.current = mixer;
        const idle = gltf.animations.find(a => a.name === 'Idle') ?? gltf.animations[0];
        mixer.clipAction(idle).play();
      }

      if (hairPath) {
        gltfLoaderRef.current.load(hairPath, (hairGltf) => {
          const hairGroup = hairGltf.scene;
          upgradeMaterials(hairGroup as THREE.Group);

          hairGroup.traverse((c) => {
            if ((c instanceof THREE.Mesh || c instanceof THREE.SkinnedMesh)) {
              const mats = Array.isArray(c.material) ? c.material : [c.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.color.copy(hexToColor(hairColor));
                }
              }
            }
          });

          const hbox = new THREE.Box3().setFromObject(hairGroup);
          const hcenter = new THREE.Vector3(); hbox.getCenter(hcenter);
          hairGroup.scale.setScalar(scale);
          const headY = size.y * scale * 0.88;
          hairGroup.position.set(-hcenter.x * scale, headY, -hcenter.z * scale);

          sceneRef.current!.add(hairGroup);
          hairGroupRef.current = hairGroup as THREE.Group;
          setLoading3D(false);
        }, undefined, () => setLoading3D(false));
      } else {
        setLoading3D(false);
      }
    }, undefined, () => setLoading3D(false));
  }, []);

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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment()).texture;
      scene.environment = envTex;
      pmrem.dispose();
    } catch {}

    const ambientLight = new THREE.AmbientLight(0xffeedd, 0.6);
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight(0xfff5e0, 2.5);
    keyLight.position.set(3, 8, 4);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x6090ff, 1.2);
    rimLight.position.set(-5, 4, -3);
    scene.add(rimLight);
    const fillLight = new THREE.DirectionalLight(0xffd0a0, 0.8);
    fillLight.position.set(2, 1, -4);
    scene.add(fillLight);

    const w = canvasRef.current.clientWidth;
    const h = canvasRef.current.clientHeight;
    renderer.setSize(w, h, false);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 1.1, 3.8);
    camera.lookAt(0, 1.0, 0);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.75;
    controls.minDistance = 2;
    controls.maxDistance = 6;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.8;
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
    const outfit = currentOutfits.find(o => o.id === config.outfitId) ?? currentOutfits[0];
    const hair = HAIR_STYLES.find(h => h.id === config.hairStyleId);
    loadCharacterModel(outfit.gltfPath, hair?.gltfPath ?? '', config.skinColor, config.hairColor, config.eyeColor);
  }, [config.outfitId, config.hairStyleId, config.skinColor, config.hairColor, config.eyeColor, config.gender, loadCharacterModel, currentOutfits]);

  useEffect(() => {
    if (!charGroupRef.current) return;
    applyColorTints(charGroupRef.current, config.skinColor, config.hairColor, config.eyeColor);
    if (hairGroupRef.current) {
      hairGroupRef.current.traverse((c) => {
        if ((c instanceof THREE.Mesh || c instanceof THREE.SkinnedMesh)) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) m.color.copy(hexToColor(config.hairColor));
          }
        }
      });
    }
  }, [config.skinColor, config.hairColor, config.eyeColor]);

  const setGender = (g: Gender) => {
    const newOutfits = g === 'female' ? FEMALE_OUTFITS : MALE_OUTFITS;
    const newHair = g === 'female' ? 'Hair_Long' : 'Hair_SimpleParted';
    setConfig(prev => ({
      ...prev,
      gender: g,
      outfitId: newOutfits[0].id,
      hairStyleId: newHair,
    }));
  };

  const handleBeginSurvival = () => {
    onComplete({ ...config, name: nameInput.trim() || 'Survivor' });
  };

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'gender',  label: 'Body',    icon: '⚡' },
    { id: 'outfit',  label: 'Outfit',  icon: '🧥' },
    { id: 'hair',    label: 'Hair',    icon: '✨' },
    { id: 'colors',  label: 'Colors',  icon: '🎨' },
    { id: 'name',    label: 'Name',    icon: '📛' },
  ];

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
        padding: '12px 28px',
        background: 'rgba(0,0,0,0.5)',
        borderBottom: '1px solid rgba(180,130,60,0.3)',
        backdropFilter: 'blur(8px)',
        flexShrink: 0,
        zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ fontSize: 28, filter: 'drop-shadow(0 0 8px #ff6b35)' }}>⚔️</div>
          <div>
            <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: '0.15em', color: '#ff8c42', textTransform: 'uppercase' }}>
              Dungeon Blade
            </div>
            <div style={{ fontSize: 11, letterSpacing: '0.3em', color: '#8899aa', textTransform: 'uppercase' }}>
              Character Creation
            </div>
          </div>
        </div>
        <button
          onClick={handleBeginSurvival}
          style={{
            background: 'linear-gradient(135deg, #c47a2a, #e8a030)',
            color: '#1a0e04',
            border: 'none',
            borderRadius: 6,
            padding: '10px 28px',
            fontSize: 14,
            fontWeight: 800,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            cursor: 'pointer',
            boxShadow: '0 0 20px rgba(200,120,30,0.4)',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 0 30px rgba(200,120,30,0.8)')}
          onMouseLeave={e => (e.currentTarget.style.boxShadow = '0 0 20px rgba(200,120,30,0.4)')}
        >
          ▶ Begin Survival
        </button>
      </header>

      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <aside style={{
          width: 340,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          background: 'rgba(8,12,20,0.85)',
          borderRight: '1px solid rgba(180,130,60,0.2)',
          backdropFilter: 'blur(12px)',
          overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', borderBottom: '1px solid rgba(180,130,60,0.2)' }}>
            {tabs.map(t => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                style={{
                  flex: 1,
                  padding: '10px 4px',
                  background: activeTab === t.id
                    ? 'linear-gradient(180deg, rgba(200,120,40,0.25) 0%, rgba(200,120,40,0.08) 100%)'
                    : 'transparent',
                  border: 'none',
                  borderBottom: activeTab === t.id ? '2px solid #c87820' : '2px solid transparent',
                  color: activeTab === t.id ? '#e8a030' : '#6677aa',
                  cursor: 'pointer',
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  transition: 'all 0.15s ease',
                }}
              >
                <span style={{ fontSize: 16 }}>{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
            {activeTab === 'gender' && (
              <GenderTab gender={config.gender} onChange={setGender} />
            )}
            {activeTab === 'outfit' && (
              <OutfitTab
                outfits={currentOutfits}
                selectedId={config.outfitId}
                onChange={id => setConfig(prev => ({ ...prev, outfitId: id }))}
              />
            )}
            {activeTab === 'hair' && (
              <HairTab
                styles={availableHair}
                selectedId={config.hairStyleId}
                onChange={id => setConfig(prev => ({ ...prev, hairStyleId: id }))}
              />
            )}
            {activeTab === 'colors' && (
              <ColorsTab
                skinColor={config.skinColor}
                hairColor={config.hairColor}
                eyeColor={config.eyeColor}
                onSkinChange={c => setConfig(prev => ({ ...prev, skinColor: c }))}
                onHairChange={c => setConfig(prev => ({ ...prev, hairColor: c }))}
                onEyeChange={c => setConfig(prev => ({ ...prev, eyeColor: c }))}
              />
            )}
            {activeTab === 'name' && (
              <NameTab value={nameInput} onChange={setNameInput} />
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
              position: 'absolute', inset: 0,
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              gap: 20,
            }}>
              <CharacterSilhouette
                skinColor={config.skinColor}
                hairColor={config.hairColor}
                gender={config.gender}
                outfitLabel={currentOutfit?.label ?? ''}
              />
              <div style={{ fontSize: 11, color: '#556677', letterSpacing: '0.1em' }}>
                3D preview · {config.gender === 'female' ? '♀' : '♂'} {currentOutfit?.label}
              </div>
            </div>
          )}

          {loading3D && !webglFailed && (
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              background: 'rgba(8,12,20,0.7)',
              backdropFilter: 'blur(4px)',
              gap: 12,
              pointerEvents: 'none',
            }}>
              <div style={{
                width: 40, height: 40, border: '3px solid rgba(200,120,40,0.2)',
                borderTop: '3px solid #c87820', borderRadius: '50%',
                animation: 'spin 0.9s linear infinite',
              }} />
              <div style={{ fontSize: 13, color: '#c87820', letterSpacing: '0.2em', textTransform: 'uppercase' }}>
                Loading Character
              </div>
            </div>
          )}

          {!webglFailed && <div style={{
            position: 'absolute', bottom: 20, left: '50%', transform: 'translateX(-50%)',
            background: 'rgba(8,12,20,0.75)',
            border: '1px solid rgba(180,130,60,0.2)',
            borderRadius: 8,
            padding: '8px 20px',
            fontSize: 12, color: '#6677aa', letterSpacing: '0.1em',
            backdropFilter: 'blur(8px)',
            pointerEvents: 'none',
          }}>
            Drag to rotate • Scroll to zoom
          </div>}

          <div style={{
            position: 'absolute', top: 20, right: 20,
            background: 'rgba(8,12,20,0.75)',
            border: '1px solid rgba(180,130,60,0.25)',
            borderRadius: 8,
            padding: '12px 16px',
            backdropFilter: 'blur(8px)',
            minWidth: 160,
          }}>
            <div style={{ fontSize: 11, color: '#6677aa', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 4 }}>
              Preview
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#e8d5b0', marginBottom: 2 }}>
              {nameInput || 'Survivor'}
            </div>
            <div style={{ fontSize: 11, color: '#c87820' }}>
              {config.gender === 'female' ? '♀ ' : '♂ '}{currentOutfit?.label}
            </div>
            <div style={{ marginTop: 8, display: 'flex', gap: 6, alignItems: 'center' }}>
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: config.skinColor, border: '1px solid rgba(255,255,255,0.2)' }} />
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: config.hairColor, border: '1px solid rgba(255,255,255,0.2)' }} />
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: config.eyeColor, border: '1px solid rgba(255,255,255,0.2)' }} />
              <div style={{ fontSize: 10, color: '#6677aa' }}>Skin / Hair / Eyes</div>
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

const GenderTab: React.FC<{ gender: Gender; onChange: (g: Gender) => void }> = ({ gender, onChange }) => (
  <div>
    <SectionLabel>Choose Gender</SectionLabel>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 24 }}>
      {(['female', 'male'] as Gender[]).map(g => (
        <button
          key={g}
          onClick={() => onChange(g)}
          style={{
            padding: '20px 12px',
            background: gender === g
              ? 'linear-gradient(135deg, rgba(200,120,40,0.35), rgba(200,120,40,0.15))'
              : 'rgba(255,255,255,0.04)',
            border: gender === g ? '2px solid #c87820' : '2px solid rgba(255,255,255,0.08)',
            borderRadius: 10,
            color: gender === g ? '#e8a030' : '#8899aa',
            cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
            transition: 'all 0.15s ease',
          }}
        >
          <span style={{ fontSize: 32 }}>{g === 'female' ? '♀' : '♂'}</span>
          <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'capitalize' }}>{g}</span>
        </button>
      ))}
    </div>

    <SectionLabel>Starting Stats</SectionLabel>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {[
        { label: 'Health', val: 100 },
        { label: 'Stamina', val: 80 },
        { label: 'Strength', val: gender === 'male' ? 12 : 10 },
        { label: 'Agility', val: gender === 'female' ? 14 : 12 },
        { label: 'Intelligence', val: 10 },
      ].map(s => (
        <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 80, fontSize: 11, color: '#8899aa' }}>{s.label}</div>
          <div style={{ flex: 1, height: 5, background: 'rgba(255,255,255,0.07)', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{ width: `${(s.val / 20) * 100}%`, height: '100%', background: 'linear-gradient(90deg, #c87820, #e8a030)', borderRadius: 3 }} />
          </div>
          <div style={{ width: 24, fontSize: 11, color: '#c87820', textAlign: 'right' }}>{s.val}</div>
        </div>
      ))}
    </div>
  </div>
);

const OutfitTab: React.FC<{ outfits: OutfitPreset[]; selectedId: string; onChange: (id: string) => void }> = ({ outfits, selectedId, onChange }) => (
  <div>
    <SectionLabel>Choose Outfit</SectionLabel>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {outfits.map(o => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          style={{
            padding: '12px 8px',
            background: selectedId === o.id
              ? 'linear-gradient(135deg, rgba(200,120,40,0.35), rgba(200,120,40,0.15))'
              : 'rgba(255,255,255,0.04)',
            border: selectedId === o.id ? '2px solid #c87820' : '2px solid rgba(255,255,255,0.08)',
            borderRadius: 8,
            color: selectedId === o.id ? '#e8a030' : '#8899aa',
            cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
            transition: 'all 0.15s ease',
          }}
        >
          <span style={{ fontSize: 22 }}>{getOutfitIcon(o.label)}</span>
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{o.label}</span>
        </button>
      ))}
    </div>
  </div>
);

const HairTab: React.FC<{ styles: HairStyle[]; selectedId: string; onChange: (id: string) => void }> = ({ styles, selectedId, onChange }) => (
  <div>
    <SectionLabel>Choose Hairstyle</SectionLabel>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {styles.map(h => (
        <button
          key={h.id}
          onClick={() => onChange(h.id)}
          style={{
            padding: '12px 8px',
            background: selectedId === h.id
              ? 'linear-gradient(135deg, rgba(200,120,40,0.35), rgba(200,120,40,0.15))'
              : 'rgba(255,255,255,0.04)',
            border: selectedId === h.id ? '2px solid #c87820' : '2px solid rgba(255,255,255,0.08)',
            borderRadius: 8,
            color: selectedId === h.id ? '#e8a030' : '#8899aa',
            cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
            transition: 'all 0.15s ease',
          }}
        >
          <span style={{ fontSize: 22 }}>{getHairIcon(h.label)}</span>
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h.label}</span>
        </button>
      ))}
    </div>
  </div>
);

const ColorsTab: React.FC<{
  skinColor: string; hairColor: string; eyeColor: string;
  onSkinChange: (c: string) => void;
  onHairChange: (c: string) => void;
  onEyeChange: (c: string) => void;
}> = ({ skinColor, hairColor, eyeColor, onSkinChange, onHairChange, onEyeChange }) => (
  <div>
    <SectionLabel>Skin Tone</SectionLabel>
    <ColorSwatches
      presets={SKIN_PRESETS}
      selected={skinColor}
      onChange={onSkinChange}
    />
    <div style={{ marginTop: 4, marginBottom: 16 }}>
      <CustomColorPicker label="Custom skin" value={skinColor} onChange={onSkinChange} />
    </div>

    <SectionLabel>Hair Color</SectionLabel>
    <ColorSwatches
      presets={HAIR_COLOR_PRESETS}
      selected={hairColor}
      onChange={onHairChange}
    />
    <div style={{ marginTop: 4, marginBottom: 16 }}>
      <CustomColorPicker label="Custom hair" value={hairColor} onChange={onHairChange} />
    </div>

    <SectionLabel>Eye Color</SectionLabel>
    <ColorSwatches
      presets={EYE_COLOR_PRESETS}
      selected={eyeColor}
      onChange={onEyeChange}
    />
    <div style={{ marginTop: 4, marginBottom: 16 }}>
      <CustomColorPicker label="Custom eyes" value={eyeColor} onChange={onEyeChange} />
    </div>
  </div>
);

const NameTab: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div>
    <SectionLabel>Your Name</SectionLabel>
    <div style={{
      background: 'rgba(255,255,255,0.04)',
      border: '1px solid rgba(180,130,60,0.3)',
      borderRadius: 8,
      padding: 4,
      marginBottom: 16,
    }}>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value.slice(0, 24))}
        maxLength={24}
        placeholder="Enter your name..."
        style={{
          width: '100%',
          background: 'transparent',
          border: 'none',
          outline: 'none',
          color: '#e8d5b0',
          fontSize: 18,
          fontWeight: 700,
          padding: '10px 12px',
          fontFamily: 'inherit',
          letterSpacing: '0.05em',
        }}
      />
    </div>
    <div style={{ fontSize: 11, color: '#556677', lineHeight: 1.6 }}>
      {value.length}/24 characters
    </div>

    <div style={{ marginTop: 24 }}>
      <SectionLabel>Backstory</SectionLabel>
      <div style={{ fontSize: 12, color: '#6677aa', lineHeight: 1.8 }}>
        You awaken in an unknown wilderness with nothing but your survival instincts.
        Build shelter, craft weapons, and forge alliances — or face the darkness alone.
      </div>
    </div>

    <div style={{ marginTop: 20 }}>
      <SectionLabel>Difficulty</SectionLabel>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {[
          { label: 'Survivor',    desc: 'Standard challenge',    color: '#4a9' },
          { label: 'Hardcore',    desc: 'Permadeath enabled',    color: '#e88' },
          { label: 'Nomad',       desc: 'Reduced difficulty',    color: '#8af' },
        ].map((d, i) => (
          <button
            key={d.label}
            onClick={() => {}}
            style={{
              padding: '10px 14px',
              background: i === 0 ? 'rgba(60,160,100,0.15)' : 'rgba(255,255,255,0.03)',
              border: i === 0 ? `1px solid rgba(60,160,100,0.5)` : '1px solid rgba(255,255,255,0.07)',
              borderRadius: 7,
              color: d.color,
              cursor: 'pointer',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              fontFamily: 'inherit',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 700 }}>{d.label}</span>
            <span style={{ fontSize: 11, opacity: 0.7 }}>{d.desc}</span>
          </button>
        ))}
      </div>
    </div>
  </div>
);

const ColorSwatches: React.FC<{
  presets: { id: string; label: string; hex: string }[];
  selected: string;
  onChange: (c: string) => void;
}> = ({ presets, selected, onChange }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
    {presets.map(p => (
      <button
        key={p.id}
        title={p.label}
        onClick={() => onChange(p.hex)}
        style={{
          width: 30, height: 30,
          borderRadius: 6,
          background: p.hex,
          border: selected === p.hex ? '2px solid #e8a030' : '2px solid rgba(255,255,255,0.1)',
          cursor: 'pointer',
          transform: selected === p.hex ? 'scale(1.2)' : 'scale(1)',
          transition: 'all 0.1s ease',
          boxShadow: selected === p.hex ? `0 0 10px ${p.hex}88` : 'none',
        }}
      />
    ))}
  </div>
);

const CustomColorPicker: React.FC<{ label: string; value: string; onChange: (c: string) => void }> = ({ label, value, onChange }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
    <label style={{ fontSize: 10, color: '#6677aa', letterSpacing: '0.1em', textTransform: 'uppercase', flex: 1 }}>{label}</label>
    <input
      type="color"
      value={value}
      onChange={e => onChange(e.target.value)}
      style={{
        width: 36, height: 28,
        border: 'none',
        borderRadius: 4,
        cursor: 'pointer',
        background: 'none',
        padding: 0,
      }}
    />
    <div style={{ fontSize: 10, color: '#556677', fontFamily: 'monospace', width: 60 }}>{value}</div>
  </div>
);

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: '0.2em',
    textTransform: 'uppercase',
    color: '#c87820',
    marginBottom: 10,
    marginTop: 4,
    display: 'flex', alignItems: 'center', gap: 8,
  }}>
    <div style={{ flex: 1, height: 1, background: 'rgba(200,120,40,0.3)' }} />
    {children}
    <div style={{ flex: 1, height: 1, background: 'rgba(200,120,40,0.3)' }} />
  </div>
);

function getOutfitIcon(label: string): string {
  const icons: Record<string, string> = {
    Adventurer: '🗺️', Survivor: '🔥', Formal: '👔', Medieval: '⚔️',
    Punk: '🤘', 'Sci-Fi': '🚀', Soldier: '🪖', Elite: '💼',
    Witch: '🔮', Engineer: '🔧', Scout: '🌿', Scavenger: '🎒',
    Settler: '🌾', Warlord: '👑', Raider: '💀', Vanguard: '🛡️',
    Commander: '🎖️', Enforcer: '🔫', Builder: '⚙️',
  };
  return icons[label] ?? '👤';
}

function getHairIcon(label: string): string {
  const icons: Record<string, string> = {
    Bald: '🧑', Buzzed: '✂️', Parted: '💇', Buns: '🎀', Long: '💁', Short: '💆', Beard: '🧔',
  };
  return icons[label] ?? '💇';
}

const CharacterSilhouette: React.FC<{
  skinColor: string;
  hairColor: string;
  gender: Gender;
  outfitLabel: string;
}> = ({ skinColor, hairColor, gender, outfitLabel }) => {
  const outfitColors: Record<string, string> = {
    Adventurer: '#5c3a1e', Survivor: '#2d4a1e', Formal: '#1a2a4a', Medieval: '#3a2a1a',
    Punk: '#2a1a3a', 'Sci-Fi': '#0a2a4a', Soldier: '#2a3a2a', Elite: '#1a1a2a',
    Witch: '#1a0a2a', Engineer: '#3a3a1a', Scout: '#1e3a1e', Scavenger: '#3a2a10',
    Settler: '#4a3a1a', Warlord: '#3a1a0a', Raider: '#1a1a1a', Vanguard: '#0a1a3a',
    Commander: '#1a1a3a', Enforcer: '#1a1a1a', Builder: '#3a2a10',
  };
  const outfitColor = outfitColors[outfitLabel] ?? '#2a3040';

  return (
    <div style={{ position: 'relative', width: 220, height: 380, userSelect: 'none' }}>
      <svg viewBox="0 0 220 380" style={{ width: '100%', height: '100%', filter: 'drop-shadow(0 0 20px rgba(200,120,40,0.2))' }}>
        {/* Head */}
        <ellipse cx="110" cy="60" rx={gender === 'female' ? 36 : 34} ry={gender === 'female' ? 42 : 40} fill={skinColor} />
        {/* Hair */}
        <ellipse cx="110" cy="32" rx={gender === 'female' ? 40 : 36} ry={gender === 'female' ? 28 : 20} fill={hairColor} />
        {gender === 'female' && (
          <>
            <path d="M74 50 Q68 100 72 120" stroke={hairColor} strokeWidth="12" fill="none" strokeLinecap="round" />
            <path d="M146 50 Q152 100 148 120" stroke={hairColor} strokeWidth="12" fill="none" strokeLinecap="round" />
          </>
        )}
        {/* Neck */}
        <rect x="100" y="96" width="20" height="18" rx="4" fill={skinColor} />
        {/* Body / torso */}
        <path
          d={gender === 'female'
            ? 'M72 114 Q65 140 62 175 Q80 190 110 192 Q140 190 158 175 Q155 140 148 114 Q130 108 110 108 Q90 108 72 114Z'
            : 'M68 114 Q60 145 58 178 Q80 192 110 192 Q140 192 162 178 Q160 145 152 114 Q134 108 110 108 Q86 108 68 114Z'}
          fill={outfitColor}
        />
        {/* Belt */}
        <rect x="62" y="186" width="96" height="12" rx="3" fill="#2a1a0a" />
        <rect x="105" y="184" width="10" height="16" rx="2" fill="#c87820" />
        {/* Arms */}
        <path d={gender === 'female' ? 'M72 118 Q55 150 54 200' : 'M68 118 Q50 155 48 205'} stroke={outfitColor} strokeWidth="22" strokeLinecap="round" fill="none" />
        <path d={gender === 'female' ? 'M148 118 Q165 150 166 200' : 'M152 118 Q170 155 172 205'} stroke={outfitColor} strokeWidth="22" strokeLinecap="round" fill="none" />
        {/* Hands */}
        <ellipse cx={gender === 'female' ? 54 : 48} cy="204" rx="12" ry="14" fill={skinColor} />
        <ellipse cx={gender === 'female' ? 166 : 172} cy="204" rx="12" ry="14" fill={skinColor} />
        {/* Legs */}
        <path d="M78 196 Q72 260 70 310" stroke={outfitColor} strokeWidth="28" strokeLinecap="round" fill="none" />
        <path d="M142 196 Q148 260 150 310" stroke={outfitColor} strokeWidth="28" strokeLinecap="round" fill="none" />
        {/* Boots */}
        <ellipse cx="70" cy="316" rx="20" ry="12" fill="#2a1a0a" />
        <ellipse cx="150" cy="316" rx="20" ry="12" fill="#2a1a0a" />
        {/* Eyes */}
        <circle cx="98" cy="58" r="5" fill="#fff" />
        <circle cx="122" cy="58" r="5" fill="#fff" />
        <circle cx="99" cy="59" r="3" fill="#1a0a0a" />
        <circle cx="123" cy="59" r="3" fill="#1a0a0a" />
        {/* Eyebrows */}
        <path d="M92 50 Q98 47 104 50" stroke={hairColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M116 50 Q122 47 128 50" stroke={hairColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
};
