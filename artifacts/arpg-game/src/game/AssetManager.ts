import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CharacterConfig, STARTING_MODEL, DEFAULT_CHARACTER_CONFIG } from './CharacterConfig';
import { prefabRegistry, type Prefab } from './PrefabRegistry';

/**
 * Compute the Y offset needed to plant a model's lowest point at y=0
 * inside its parent group. Returns `-bbox.min.y` so callers can do
 * `model.position.y = footOffsetY` and have feet sit on the ground.
 *
 * Internally uses Box3.setFromObject which traverses every child mesh
 * and accumulates world-space bounds, so any per-mesh translation/scale
 * baked into the rig is included. Must be called *after* any group-level
 * `.scale.setScalar(...)` so the bbox is in final units.
 */
function computeFootOffset(group: THREE.Object3D): number {
  // Make sure transforms are flushed to world matrices before the bbox
  // pass — Box3.setFromObject reads world matrices, not local positions.
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!isFinite(box.min.y)) return 0;
  return -box.min.y;
}

export interface EnemyModelDef {
  key: string;
  fbxPath: string;
  texturePath: string;
  scale: number;
  yOffset: number;
  color: number;
}

export interface LoadedEnemyTemplate {
  group: THREE.Group;
  animations: THREE.AnimationClip[];
  scale: number;
  yOffset: number;
  /**
   * Distance to add to the model's local Y so its lowest point sits at
   * y=0 in its parent group. Computed once from the model's bounding box
   * after `.scale` has been applied. Without this, FBX/GLB rigs whose
   * origin is at the hips end up half-buried when planted at the ground.
   */
  footOffsetY: number;
}

export interface LoadedPlayerTemplate {
  group: THREE.Group;
  animations: THREE.AnimationClip[];
  /** See LoadedEnemyTemplate.footOffsetY. */
  footOffsetY: number;
}

export interface TextureLoadOpts {
  /** Treat as color (sRGB) vs data (linear). Defaults to false (linear). */
  srgb?: boolean;
  /** UV repeat factor — applied to both s and t. */
  repeat?: number;
  /** Use max anisotropic filtering. Defaults to true. */
  anisotropy?: boolean;
  /** Wrap mode. Defaults to RepeatWrapping when repeat is set, else ClampToEdge. */
  wrap?: THREE.Wrapping;
}

/**
 * Hardcoded fallback enemy defs. Used when the PrefabRegistry can't reach the
 * server AND has no localStorage cache (i.e. genuine cold start with no API).
 * Prefer reading from `assetManager.enemyDefs` after `loadAll()` has run —
 * it'll be the live server list when the API is up.
 */
export const ENEMY_DEFS: EnemyModelDef[] = [
  { key: 'clown',       fbxPath: '/models/enemies/clown/clown.fbx',             texturePath: '/models/enemies/clown/texture.png',       scale: 0.014, yOffset: 0, color: 0xe84060 },
  { key: 'doctor',      fbxPath: '/models/enemies/doctor/doctor.fbx',           texturePath: '/models/enemies/doctor/texture.png',      scale: 0.014, yOffset: 0, color: 0x80c0ff },
  { key: 'masked',      fbxPath: '/models/enemies/masked/masked.fbx',           texturePath: '/models/enemies/masked/texture.png',      scale: 0.014, yOffset: 0, color: 0x222222 },
  { key: 'miner',       fbxPath: '/models/enemies/miner/miner.fbx',             texturePath: '/models/enemies/miner/texture.png',       scale: 0.014, yOffset: 0, color: 0xaa8855 },
  { key: 'scarecrow',   fbxPath: '/models/enemies/scarecrow/scarecrow.fbx',     texturePath: '/models/enemies/scarecrow/texture.png',   scale: 0.014, yOffset: 0, color: 0xccaa44 },
  { key: 'seaexplorer', fbxPath: '/models/enemies/seaexplorer/seaexplorer.fbx', texturePath: '/models/enemies/seaexplorer/texture.png', scale: 0.014, yOffset: 0, color: 0x3377cc },
];

/**
 * Convert a monster prefab row into the legacy EnemyModelDef shape used by
 * the loader/AI. Returns null when the prefab has no `data.legacyKey` (so we
 * skip the 80 draft attached_assets monsters that aren't wired up yet).
 */
function prefabToEnemyDef(p: Prefab): EnemyModelDef | null {
  const data = (p.data ?? {}) as { legacyKey?: string; tintColor?: number };
  if (!data.legacyKey || !p.modelPath || !p.texturePath) return null;
  return {
    key: data.legacyKey,
    fbxPath: p.modelPath,
    texturePath: p.texturePath,
    scale: p.scale,
    yOffset: 0,
    color: data.tintColor ?? 0xffffff,
  };
}

/**
 * Centralized asset hub. Owns the only LoadingManager in the app.
 *
 * Every loader in the codebase (GLTF, FBX, Texture) routes through this
 * class so that:
 *   - load progress is unified for the boot screen
 *   - textures are de-duplicated (cache by key)
 *   - all textures get the renderer's max anisotropy automatically
 *   - colorSpace is set explicitly (sRGB for color maps, linear for data)
 */
export class AssetManager {
  private renderer: THREE.WebGLRenderer;
  private loadingManager: THREE.LoadingManager;
  private gltfLoader: GLTFLoader;
  private fbxLoader: FBXLoader;
  private textureLoader: THREE.TextureLoader;
  private maxAnisotropy: number;

  enemyTemplates: Map<string, LoadedEnemyTemplate> = new Map();
  playerTemplate: LoadedPlayerTemplate | null = null;
  stylizedGunsTemplate: THREE.Group | null = null;

  /**
   * Resolved enemy defs for this run — populated by loadAll() from the
   * PrefabRegistry, falling back to the hardcoded ENEMY_DEFS when the
   * registry has nothing live.
   */
  enemyDefs: EnemyModelDef[] = ENEMY_DEFS;

  /** Generated IBL environment map (RoomEnvironment via PMREM). */
  envMap: THREE.Texture | null = null;

  private texCache: Map<string, THREE.Texture> = new Map();
  private allTextures: THREE.Texture[] = [];
  private allGeometries: THREE.BufferGeometry[] = [];
  private allMaterials: THREE.Material[] = [];

  onProgress: ((fraction: number, url: string) => void) | null = null;
  onError: ((url: string) => void) | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    this.loadingManager = new THREE.LoadingManager(
      () => {},
      (url, loaded, total) => {
        this.onProgress?.(loaded / total, url);
      },
      (url) => {
        // FBXLoader tries to resolve embedded texture references that no longer
        // exist on disk (we ship renamed/optimized versions and override the
        // material anyway). Silence those — log everything else.
        if (!/Stylized Gun Models|Stylized Guns Models/.test(url)) {
          console.warn(`[AssetManager] Load error: ${url}`);
        }
        this.onError?.(url);
      }
    );

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    this.fbxLoader = new FBXLoader(this.loadingManager);
    this.textureLoader = new THREE.TextureLoader(this.loadingManager);

    THREE.Cache.enabled = true;
  }

  /** Expose the shared loading manager for external loaders (e.g. GLBLocationSystem). */
  getLoadingManager(): THREE.LoadingManager {
    return this.loadingManager;
  }

  /**
   * Generate a synthetic IBL from RoomEnvironment. Done at construction
   * because it doesn't need any disk I/O — pure render-target work.
   */
  buildEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }

  /**
   * Load every asset the game needs. Resolves once all are settled.
   * Failed loads warn but don't reject (graceful degradation to fallbacks).
   */
  async loadAll(onProgress?: (fraction: number) => void, characterConfig: CharacterConfig = DEFAULT_CHARACTER_CONFIG): Promise<void> {
    this.onProgress = onProgress ? (f) => onProgress(f) : null;

    // Pull live entity defs from the server before we start GPU loads. Falls
    // back to hardcoded ENEMY_DEFS if both /api/prefabs and the local cache
    // are unreachable.
    await prefabRegistry.ensureLoaded();
    const liveDefs = prefabRegistry
      .getByKind('monster')
      .filter((p) => !p.draft)
      .map(prefabToEnemyDef)
      .filter((d): d is EnemyModelDef => d !== null);
    this.enemyDefs = liveDefs.length > 0 ? liveDefs : ENEMY_DEFS;
    console.info(
      `[AssetManager] using ${this.enemyDefs.length} enemy defs ` +
        `(${liveDefs.length > 0 ? 'from registry' : 'hardcoded fallback'})`,
    );

    const tasks: Promise<unknown>[] = [
      this.loadCharacterGLTF(characterConfig),
      ...this.enemyDefs.map((def) => this.loadEnemyFBX(def)),

      // Horror floor pack
      this.loadTexture('floor_albedo',     '/textures/horror/floor_albedo.jpg',    { srgb: true,  repeat: 60 }),
      this.loadTexture('floor_normal',     '/textures/horror/floor_normal.png',    { srgb: false, repeat: 60 }),
      this.loadTexture('floor_roughness',  '/textures/horror/floor_roughness.jpg', { srgb: false, repeat: 60 }),
      this.loadTexture('arena_albedo',     '/textures/horror/floor_albedo.jpg',    { srgb: true,  repeat: 12 }),
      this.loadTexture('arena_normal',     '/textures/horror/floor_normal.png',    { srgb: false, repeat: 12 }),
      this.loadTexture('arena_roughness',  '/textures/horror/floor_roughness.jpg', { srgb: false, repeat: 12 }),
      this.loadTexture('wall_albedo',      '/textures/horror/wall_albedo.jpg',     { srgb: true,  repeat: 1 }),
      this.loadTexture('wall_normal',      '/textures/horror/wall_normal.png',     { srgb: false, repeat: 1 }),
      this.loadTexture('wall_roughness',   '/textures/horror/wall_roughness.jpg',  { srgb: false, repeat: 1 }),

      // Stylized guns FBX (single mesh, all guns staggered on shared atlas)
      this.loadStylizedGunsFBX(),
    ];

    await Promise.allSettled(tasks);
  }

  /**
   * Promise-based texture loader. Caches by key; subsequent calls with the
   * same key return the cached texture even if `url`/`opts` differ.
   *
   * Color maps must pass `srgb: true`. Data maps (normal/roughness/metallic)
   * must omit it (or set false) so values aren't gamma-corrected.
   */
  loadTexture(key: string, url: string, opts: TextureLoadOpts = {}): Promise<THREE.Texture> {
    const cached = this.texCache.get(key);
    if (cached) return Promise.resolve(cached);

    return new Promise<THREE.Texture>((resolve, reject) => {
      this.textureLoader.load(
        url,
        (tex) => {
          tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          if (opts.repeat !== undefined) {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(opts.repeat, opts.repeat);
          } else if (opts.wrap !== undefined) {
            tex.wrapS = tex.wrapT = opts.wrap;
          }
          if (opts.anisotropy !== false) {
            tex.anisotropy = this.maxAnisotropy;
          }
          tex.needsUpdate = true;

          this.texCache.set(key, tex);
          this.allTextures.push(tex);
          resolve(tex);
        },
        undefined,
        (err) => {
          console.warn(`[AssetManager] Texture failed (${key} <- ${url}):`, err);
          reject(err);
        }
      );
    });
  }

  getTexture(key: string): THREE.Texture | null {
    return this.texCache.get(key) ?? null;
  }

  /**
   * Load the player character GLTF selected during character creation.
   * Renames animation clips to match the LocomotionAnimator's expected names,
   * applies skin/hair/eye color tints to materials, and stores the result as
   * the playerTemplate.
   */
  private loadCharacterGLTF(config: CharacterConfig): Promise<void> {
    const gltfPath = STARTING_MODEL[config.gender];

    // Animation name mapping: GLTF clip name → engine clip name
    // The LocomotionAnimator expects: Idle, Walk, Run, StrafeLeft, StrafeRight,
    // StrafeLeftWalk, StrafeRightWalk. One-shots: Attack, Jump, Death, Hit.
    const ANIM_MAP: Record<string, string> = {
      'Idle':         'Idle',
      'Idle_Neutral': 'Idle',
      'Walk':         'Walk',
      'Run':          'Run',
      'Run_Left':     'StrafeLeft',
      'Run_Right':    'StrafeRight',
      'Roll':         'Jump',
      'Sword_Slash':  'Attack',
      'Punch_Left':   'Attack',
      'Death':        'Death',
      'HitRecieve':   'Hit',
      'HitRecieve_2': 'Hit',
      'Interact':     'Interact',
      'Wave':         'Wave',
    };

    return new Promise<void>((resolve) => {
      this.gltfLoader.load(gltfPath, (gltf) => {
        const group = gltf.scene as THREE.Group;

        group.traverse((child) => {
          if (child instanceof THREE.Mesh || child instanceof THREE.SkinnedMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            this.upgradeToStandard(child);
            if (child instanceof THREE.SkinnedMesh && child.geometry) {
              child.geometry.computeBoundingBox();
              child.geometry.computeBoundingSphere();
            }
          }
        });

        this.applyCharacterColors(group, config.skinColor, config.hairColor, config.eyeColor);

        const merged: THREE.AnimationClip[] = [];
        const usedTargetNames = new Set<string>();

        for (const clip of gltf.animations) {
          const targetName = ANIM_MAP[clip.name] ?? clip.name;
          const cloned = clip.clone();
          cloned.name = targetName;
          const stripped = this.stripRootMotion(cloned);

          if (!usedTargetNames.has(targetName)) {
            merged.push(stripped);
            usedTargetNames.add(targetName);
          }
        }

        // Duplicate strafes as walk variants if not present
        const sl = merged.find(c => c.name === 'StrafeLeft');
        const sr = merged.find(c => c.name === 'StrafeRight');
        if (sl && !usedTargetNames.has('StrafeLeftWalk')) {
          const slw = sl.clone(); slw.name = 'StrafeLeftWalk'; merged.push(slw);
        }
        if (sr && !usedTargetNames.has('StrafeRightWalk')) {
          const srw = sr.clone(); srw.name = 'StrafeRightWalk'; merged.push(srw);
        }

        const footOffsetY = computeFootOffset(group);
        this.playerTemplate = { group, animations: merged, footOffsetY };
        console.log(
          `[AssetManager] Character GLTF loaded (${gltfPath}):`,
          merged.map(c => c.name).join(', '),
          `(footOffsetY=${footOffsetY.toFixed(3)})`,
        );
        resolve();
      }, undefined, (err) => {
        console.warn(`[AssetManager] Character GLTF load failed (${gltfPath}):`, err);
        // Fall back to Mixamo locomotion clips if character GLTF fails
        this.loadPlayerLocomotion().then(resolve, resolve);
      });
    });
  }

  /**
   * Apply skin, hair, and eye color tints to the loaded character mesh.
   * Materials are matched by name convention: "Skin" → skin color,
   * "Hair*" / "Eyebrows" → hair color, "Eye" → eye color.
   */
  private applyCharacterColors(group: THREE.Group, skinHex: string, hairHex: string, eyeHex: string) {
    const skin = new THREE.Color(skinHex);
    const hair = new THREE.Color(hairHex);
    const eye  = new THREE.Color(eyeHex);

    group.traverse((child) => {
      if (!(child instanceof THREE.Mesh) && !(child instanceof THREE.SkinnedMesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        const n = (mat.name ?? '').toLowerCase();
        if (n === 'skin')                           mat.color.copy(skin);
        else if (n.startsWith('hair') || n === 'eyebrows') mat.color.copy(hair);
        else if (n === 'eye')                       mat.color.copy(eye);
      }
    });
  }

  /**
   * Load the player skeleton from idle.glb and merge animation clips from
   * the other locomotion GLBs (walking, run, strafes, jump, turns). All
   * clips use the same Mixamo bone hierarchy so they play on the same
   * mixer with no retargeting.
   *
   * Root motion (Hips position track) is stripped from every clip — the
   * controller drives world position itself, so a baked-in hip translate
   * would make the model slide away from where it should be.
   */
  private loadPlayerLocomotion(): Promise<void> {
    const base = '/models/animations/';
    const clipMap: { name: string; path: string }[] = [
      { name: 'Idle',             path: base + 'idle.glb' },
      { name: 'Walk',             path: base + 'walking.glb' },
      { name: 'Run',              path: base + 'run.glb' },
      { name: 'Jump',             path: base + 'jump.glb' },
      { name: 'StrafeLeft',       path: base + 'left_strafe.glb' },
      { name: 'StrafeRight',      path: base + 'right_strafe.glb' },
      { name: 'StrafeLeftWalk',   path: base + 'left_strafe_walk.glb' },
      { name: 'StrafeRightWalk',  path: base + 'right_strafe_walk.glb' },
      { name: 'TurnLeft',         path: base + 'left_turn.glb' },
      { name: 'TurnRight',        path: base + 'right_turn.glb' },
    ];

    const loadOne = (path: string) =>
      new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((res, rej) => {
        this.gltfLoader.load(
          path,
          (gltf) => res({ scene: gltf.scene, animations: gltf.animations }),
          undefined,
          (err) => rej(err),
        );
      });

    return (async () => {
      try {
        // First file is idle — it provides the skinned mesh whose bone
        // hierarchy matches every other locomotion clip (all are Mixamo
        // exports). Trying to use a non-Mixamo-rigged character mesh
        // here means the animation tracks fail to bind (the model just
        // stands in T-pose), so we keep this skeleton authoritative.
        const first = await loadOne(clipMap[0].path);
        const group = first.scene;
        group.traverse((child) => {
          if (child instanceof THREE.Mesh || child instanceof THREE.SkinnedMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            this.upgradeToStandard(child);
            if (child instanceof THREE.SkinnedMesh && child.geometry) {
              child.geometry.computeBoundingBox();
              child.geometry.computeBoundingSphere();
            }
          }
        });

        const merged: THREE.AnimationClip[] = [];
        if (first.animations[0]) {
          const c = first.animations[0].clone();
          c.name = 'Idle';
          merged.push(this.stripRootMotion(c));
        }

        const rest = await Promise.all(
          clipMap.slice(1).map(async (entry) => {
            try {
              const g = await loadOne(entry.path);
              const c = g.animations[0];
              if (!c) return null;
              const cloned = c.clone();
              cloned.name = entry.name;
              return this.stripRootMotion(cloned);
            } catch (err) {
              console.warn(`[AssetManager] Locomotion clip ${entry.name} failed:`, err);
              return null;
            }
          }),
        );
        for (const c of rest) if (c) merged.push(c);

        const footOffsetY = computeFootOffset(group);
        this.playerTemplate = { group, animations: merged, footOffsetY };
        console.log(
          '[AssetManager] Player locomotion loaded:',
          merged.map((c) => c.name).join(', '),
          `(footOffsetY=${footOffsetY.toFixed(3)})`,
        );
      } catch (err) {
        console.warn('[AssetManager] Player locomotion failed (using procedural fallback):', err);
      }
    })();
  }

  /**
   * Remove translation tracks on the root/hips bone so animation playback
   * doesn't displace the model in world space. Rotation tracks on the same
   * bone are preserved (they're how the spine bends/leans).
   */
  private stripRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
    // Track names look like 'mixamorigHips.position' or 'Armature.position'.
    // Only strip translation on the actual root bone — not, e.g., a child
    // 'LeftHipExtra' joint that happens to contain 'hip'. Anchoring on
    // word-boundary 'Hips' or 'Root' (and the explicit 'Armature' root
    // common in non-Mixamo rigs) is safer than a broad /hip|root/.
    clip.tracks = clip.tracks.filter((t) => {
      const isRootBone = /(^|[._:|])(mixamorigHips|Hips|Root|Armature)\.position$/i.test(t.name);
      return !isRootBone;
    });
    return clip;
  }

  private loadEnemyFBX(def: EnemyModelDef): Promise<void> {
    return new Promise<void>((resolve) => {
      const texture = this.textureLoader.load(def.texturePath);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.anisotropy = this.maxAnisotropy;
      this.allTextures.push(texture);

      this.fbxLoader.load(
        def.fbxPath,
        (fbx) => {
          fbx.scale.setScalar(def.scale);

          const mat = new THREE.MeshStandardMaterial({
            map: texture,
            roughness: 0.82,
            metalness: 0.05,
            envMapIntensity: 0.5,
          });
          this.allMaterials.push(mat);

          fbx.traverse((child) => {
            if (child instanceof THREE.Mesh || child instanceof THREE.SkinnedMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              if (Array.isArray(child.material)) {
                child.material = child.material.map(() => mat);
              } else {
                child.material = mat;
              }
              if (child.geometry) this.allGeometries.push(child.geometry);
            }
          });

          // Measured *after* scale.setScalar above, so the bbox is in
          // post-scale local units. Saves us from re-measuring per spawn.
          const footOffsetY = computeFootOffset(fbx);
          this.enemyTemplates.set(def.key, {
            group: fbx,
            animations: fbx.animations,
            scale: def.scale,
            yOffset: def.yOffset,
            footOffsetY,
          });
          resolve();
        },
        undefined,
        (err) => {
          console.warn(`[AssetManager] FBX failed (${def.key}):`, err);
          resolve();
        }
      );
    });
  }

  /**
   * Stylized Guns FBX is a single mesh with all guns on a shared atlas.
   * We load it as a template; weapon code can clone + sub-mesh-extract later.
   */
  private loadStylizedGunsFBX(): Promise<void> {
    return new Promise<void>((resolve) => {
      Promise.allSettled([
        this.loadTexture('guns_albedo',    '/models/Stylized_Guns_BaseColor.png', { srgb: true }),
        this.loadTexture('guns_normal',    '/models/Stylized_Guns_Normal.png',    { srgb: false }),
        this.loadTexture('guns_roughness', '/models/Stylized_Guns_Roughness.png', { srgb: false }),
      ]).then(() => {
        this.fbxLoader.load(
          '/models/Stylized_Guns.fbx',
          (fbx) => {
            const mat = new THREE.MeshStandardMaterial({
              map: this.getTexture('guns_albedo') ?? undefined,
              normalMap: this.getTexture('guns_normal') ?? undefined,
              roughnessMap: this.getTexture('guns_roughness') ?? undefined,
              roughness: 0.85,
              metalness: 0.45,
              envMapIntensity: 1.0,
            });
            this.allMaterials.push(mat);

            fbx.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.material = mat;
                if (child.geometry) this.allGeometries.push(child.geometry);
              }
            });

            this.stylizedGunsTemplate = fbx;
            resolve();
          },
          undefined,
          (err) => {
            console.warn('[AssetManager] Stylized Guns FBX failed:', err);
            resolve();
          }
        );
      });
    });
  }

  private upgradeToStandard(mesh: THREE.Mesh | THREE.SkinnedMesh) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m, i) => {
      if (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshPhongMaterial) {
        // MeshPhysicalMaterial gives us a `sheen` channel — perfect for cloth.
        // The character is a survivor in fabric clothing, so a soft warm sheen
        // catches grazing light convincingly without needing custom shaders.
        const std = new THREE.MeshPhysicalMaterial({
          color: (m as THREE.MeshLambertMaterial).color,
          map: (m as THREE.MeshLambertMaterial).map,
          roughness: 0.78,
          metalness: 0.05,
          envMapIntensity: 0.7,
          sheen: 0.55,
          sheenRoughness: 0.85,
          sheenColor: new THREE.Color(0xffd9b0),
          clearcoat: 0.05,
          clearcoatRoughness: 0.8,
        });
        if ((m as THREE.MeshLambertMaterial).map) {
          (m as THREE.MeshLambertMaterial).map!.colorSpace = THREE.SRGBColorSpace;
        }
        if (Array.isArray(mesh.material)) {
          (mesh.material as THREE.Material[])[i] = std;
        } else {
          mesh.material = std;
        }
        this.allMaterials.push(std);
        m.dispose();
      }
    });
  }

  clonePlayerTemplate(): {
    group: THREE.Group;
    mixer: THREE.AnimationMixer | null;
    animations: THREE.AnimationClip[];
    footOffsetY: number;
  } | null {
    if (!this.playerTemplate) return null;
    // SkeletonUtils.clone is required for SkinnedMesh — the default
    // Object3D.clone() copies bone Object3Ds but leaves the cloned
    // SkinnedMesh.skeleton.bones array pointing at the *original* bones.
    // The mixer would then animate the new clones while the mesh renders
    // the original bind pose (character looks frozen/invisible).
    const cloned = SkeletonUtils.clone(this.playerTemplate.group) as THREE.Group;
    const mixer = this.playerTemplate.animations.length > 0
      ? new THREE.AnimationMixer(cloned)
      : null;
    return {
      group: cloned,
      mixer,
      animations: this.playerTemplate.animations,
      footOffsetY: this.playerTemplate.footOffsetY,
    };
  }

  cloneEnemyTemplate(key: string): {
    group: THREE.Group;
    mixer: THREE.AnimationMixer | null;
    animations: THREE.AnimationClip[];
    footOffsetY: number;
  } | null {
    const template = this.enemyTemplates.get(key);
    if (!template) return null;
    // SkeletonUtils handles SkinnedMesh skeleton remapping automatically
    // (see clonePlayerTemplate for why this matters). The previous manual
    // re-bind worked for some FBX rigs but mis-rendered others.
    const cloned = SkeletonUtils.clone(template.group) as THREE.Group;
    const mixer = template.animations.length > 0 ? new THREE.AnimationMixer(cloned) : null;
    return {
      group: cloned,
      mixer,
      animations: template.animations,
      footOffsetY: template.footOffsetY,
    };
  }

  getLoadedEnemyKeys(): string[] {
    return Array.from(this.enemyTemplates.keys());
  }

  dispose() {
    this.allTextures.forEach((t) => t.dispose());
    this.allGeometries.forEach((g) => g.dispose());
    this.allMaterials.forEach((m) => m.dispose());
    this.envMap?.dispose();
    this.allTextures = [];
    this.allGeometries = [];
    this.allMaterials = [];
    this.texCache.clear();
    this.enemyTemplates.clear();
    this.playerTemplate = null;
    this.stylizedGunsTemplate = null;
    this.envMap = null;
  }
}
