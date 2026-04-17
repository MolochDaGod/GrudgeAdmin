import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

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
}

export interface LoadedPlayerTemplate {
  group: THREE.Group;
  animations: THREE.AnimationClip[];
}

export const ENEMY_DEFS: EnemyModelDef[] = [
  { key: 'clown',      fbxPath: '/models/enemies/clown/clown.fbx',           texturePath: '/models/enemies/clown/texture.png',       scale: 0.014, yOffset: 0,    color: 0xe84060 },
  { key: 'doctor',     fbxPath: '/models/enemies/doctor/doctor.fbx',         texturePath: '/models/enemies/doctor/texture.png',      scale: 0.014, yOffset: 0,    color: 0x80c0ff },
  { key: 'masked',     fbxPath: '/models/enemies/masked/masked.fbx',         texturePath: '/models/enemies/masked/texture.png',      scale: 0.014, yOffset: 0,    color: 0x222222 },
  { key: 'miner',      fbxPath: '/models/enemies/miner/miner.fbx',           texturePath: '/models/enemies/miner/texture.png',       scale: 0.014, yOffset: 0,    color: 0xaa8855 },
  { key: 'scarecrow',  fbxPath: '/models/enemies/scarecrow/scarecrow.fbx',   texturePath: '/models/enemies/scarecrow/texture.png',   scale: 0.014, yOffset: 0,    color: 0xccaa44 },
  { key: 'seaexplorer',fbxPath: '/models/enemies/seaexplorer/seaexplorer.fbx', texturePath: '/models/enemies/seaexplorer/texture.png', scale: 0.014, yOffset: 0, color: 0x3377cc },
];

export class AssetManager {
  private loadingManager: THREE.LoadingManager;
  private gltfLoader: GLTFLoader;
  private fbxLoader: FBXLoader;
  private textureLoader: THREE.TextureLoader;

  enemyTemplates: Map<string, LoadedEnemyTemplate> = new Map();
  playerTemplate: LoadedPlayerTemplate | null = null;

  private allTextures: THREE.Texture[] = [];
  private allGeometries: THREE.BufferGeometry[] = [];
  private allMaterials: THREE.Material[] = [];

  onProgress: ((fraction: number, url: string) => void) | null = null;
  onError: ((url: string) => void) | null = null;

  constructor() {
    this.loadingManager = new THREE.LoadingManager(
      () => {},
      (url, loaded, total) => {
        this.onProgress?.(loaded / total, url);
      },
      (url) => {
        console.warn(`[AssetManager] Load error: ${url}`);
        this.onError?.(url);
      }
    );

    this.gltfLoader = new GLTFLoader(this.loadingManager);
    this.fbxLoader = new FBXLoader(this.loadingManager);
    this.textureLoader = new THREE.TextureLoader(this.loadingManager);
  }

  async loadAll(onProgress?: (fraction: number) => void): Promise<void> {
    this.onProgress = onProgress ? (f) => onProgress(f) : null;

    const tasks: Promise<void>[] = [
      this.loadPlayerGLB('/models/characters/male_survivor_1.glb'),
      ...ENEMY_DEFS.map(def => this.loadEnemyFBX(def)),
    ];

    await Promise.allSettled(tasks);
  }

  private loadPlayerGLB(path: string): Promise<void> {
    return new Promise<void>((resolve) => {
      this.gltfLoader.load(
        path,
        (gltf) => {
          const group = gltf.scene;

          group.traverse((child) => {
            if (child instanceof THREE.Mesh || child instanceof THREE.SkinnedMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              this.upgradeToStandard(child);
            }
          });

          this.playerTemplate = {
            group,
            animations: gltf.animations,
          };
          resolve();
        },
        undefined,
        (err) => {
          console.warn('[AssetManager] Player GLB failed:', err);
          resolve();
        }
      );
    });
  }

  private loadEnemyFBX(def: EnemyModelDef): Promise<void> {
    return new Promise<void>((resolve) => {
      const texture = this.textureLoader.load(def.texturePath);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      this.allTextures.push(texture);

      this.fbxLoader.load(
        def.fbxPath,
        (fbx) => {
          fbx.scale.setScalar(def.scale);

          const mat = new THREE.MeshStandardMaterial({
            map: texture,
            roughness: 0.82,
            metalness: 0.05,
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

          this.enemyTemplates.set(def.key, {
            group: fbx,
            animations: fbx.animations,
            scale: def.scale,
            yOffset: def.yOffset,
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

  private upgradeToStandard(mesh: THREE.Mesh | THREE.SkinnedMesh) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m, i) => {
      if (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshPhongMaterial) {
        const std = new THREE.MeshStandardMaterial({
          color: (m as any).color,
          map: (m as any).map,
          roughness: 0.75,
          metalness: 0.1,
        });
        if ((m as any).map) {
          (m as any).map.colorSpace = THREE.SRGBColorSpace;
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

  clonePlayerTemplate(): { group: THREE.Group; mixer: THREE.AnimationMixer | null; animations: THREE.AnimationClip[] } | null {
    if (!this.playerTemplate) return null;

    const cloned = this.playerTemplate.group.clone(true);
    const mixer = this.playerTemplate.animations.length > 0
      ? new THREE.AnimationMixer(cloned)
      : null;

    return { group: cloned, mixer, animations: this.playerTemplate.animations };
  }

  cloneEnemyTemplate(key: string): { group: THREE.Group; mixer: THREE.AnimationMixer | null; animations: THREE.AnimationClip[] } | null {
    const template = this.enemyTemplates.get(key);
    if (!template) return null;

    const cloned = template.group.clone(true);

    cloned.traverse((child) => {
      if (child instanceof THREE.SkinnedMesh) {
        child.bind(child.skeleton, child.bindMatrix);
      }
    });

    const mixer = template.animations.length > 0
      ? new THREE.AnimationMixer(cloned)
      : null;

    return { group: cloned, mixer, animations: template.animations };
  }

  getLoadedEnemyKeys(): string[] {
    return Array.from(this.enemyTemplates.keys());
  }

  dispose() {
    this.allTextures.forEach(t => t.dispose());
    this.allGeometries.forEach(g => g.dispose());
    this.allMaterials.forEach(m => m.dispose());
    this.allTextures = [];
    this.allGeometries = [];
    this.allMaterials = [];
    this.enemyTemplates.clear();
    this.playerTemplate = null;
  }
}
