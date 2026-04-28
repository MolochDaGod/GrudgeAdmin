/**
 * GLBLocationSystem — loads the 4 world-location GLBs and places them at
 * their designated WorldGen settlement anchors.
 *
 * Responsibilities:
 *   • Scale each scene to a target world-space footprint.
 *   • Terrain-snap the root (median of a 5×5 ground sample grid).
 *   • Build BVH on every static mesh for collision.
 *   • Fix materials (IBL intensity, clamp emissive).
 *   • Collect door proxies (by name) for InteriorPortalSystem.
 *   • Collect breakable wall/ceiling meshes for BreakableWallSystem.
 *
 * Downstream systems query getDoorProxies() and getBreakableMeshes()
 * after loadAll() resolves.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { getSettlements } from './WorldGen';
import { groundY } from '../GroundSampler';
import { LAYERS } from '../Layers';

// ── Public API types ──────────────────────────────────────────────────────────

export interface DoorProxy {
  mesh: THREE.Object3D;
  worldPosition: THREE.Vector3;
  normalDir: THREE.Vector3;  // outward door-face normal (world space)
  locationId: string;
}

// ── Internal config ───────────────────────────────────────────────────────────

interface LocationCfg {
  id: string;
  file: string;                          // filename under public/locations/
  settlementType: 'town' | 'camp';
  settlementIndex: number;               // 0-based index within that type list
  targetRadius: number;                  // desired world-space half-extent (m)
}

const CONFIGS: LocationCfg[] = [
  { id: 'main-town',       file: 'main-town.glb',       settlementType: 'town', settlementIndex: 0, targetRadius: 120 },
  { id: 'market-district', file: 'market-district.glb', settlementType: 'town', settlementIndex: 1, targetRadius:  60 },
  { id: 'misty-town',      file: 'misty-town.glb',      settlementType: 'town', settlementIndex: 2, targetRadius:  80 },
  { id: 'encampment',      file: 'encampment.glb',      settlementType: 'camp', settlementIndex: 0, targetRadius:  40 },
];

// Name-pattern sets for mesh classification (case-insensitive substring match).
const DOOR_KW     = ['door', 'gate', 'entrance', 'doorway', 'portal', 'enter'];
const WALL_KW     = ['wall', 'ceiling', 'ceil', 'roof', 'partition', 'plank', 'board', 'beam', 'panel'];
const FLOOR_KW    = ['floor', 'ground', 'pavement', 'street', 'road', 'path', 'terrain', 'tile'];

// ── System class ──────────────────────────────────────────────────────────────

export class GLBLocationSystem {
  private loader: GLTFLoader;
  private doorProxies: DoorProxy[] = [];
  private breakableMeshes: THREE.Mesh[] = [];
  private rootGroups: THREE.Group[] = [];

  constructor(private scene: THREE.Scene) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    dracoLoader.preload();

    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(dracoLoader);
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Load and place all configured GLB locations.
   * Resolves when all loads are settled (failed loads are skipped gracefully).
   */
  async loadAll(basePath = '/'): Promise<void> {
    const settlements = getSettlements();
    const towns = settlements.filter(s => s.type === 'town');
    const camps = settlements.filter(s => s.type === 'camp');

    const base = basePath.endsWith('/') ? basePath : basePath + '/';

    await Promise.allSettled(
      CONFIGS.map(cfg => {
        const pool   = cfg.settlementType === 'town' ? towns : camps;
        const anchor = pool[cfg.settlementIndex];
        if (!anchor) {
          console.warn(
            `[GLBLocationSystem] No ${cfg.settlementType}[${cfg.settlementIndex}]` +
            ` settlement found — skipping "${cfg.id}".`,
          );
          return Promise.resolve();
        }
        const url = `${base}locations/${cfg.file}`;
        return this.loadOne(cfg, url, anchor.x, anchor.z);
      }),
    );

    console.info(
      `[GLBLocationSystem] Loaded ${this.rootGroups.length}/${CONFIGS.length} locations.` +
      ` Doors: ${this.doorProxies.length}  Breakables: ${this.breakableMeshes.length}`,
    );
  }

  getDoorProxies():    DoorProxy[]    { return this.doorProxies; }
  getBreakableMeshes(): THREE.Mesh[] { return this.breakableMeshes; }

  dispose(): void {
    for (const grp of this.rootGroups) {
      this.scene.remove(grp);
      grp.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => m.dispose());
        }
      });
    }
    this.rootGroups      = [];
    this.doorProxies     = [];
    this.breakableMeshes = [];
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private loadOne(
    cfg: LocationCfg,
    url: string,
    anchorX: number,
    anchorZ: number,
  ): Promise<void> {
    return new Promise(resolve => {
      this.loader.load(
        url,
        gltf => {
          try {
            this.placeGroup(gltf.scene as THREE.Group, cfg, anchorX, anchorZ);
          } catch (err) {
            console.warn(`[GLBLocationSystem] Placement error for "${cfg.id}":`, err);
          }
          resolve();
        },
        undefined,
        err => {
          console.warn(`[GLBLocationSystem] Failed to load "${url}":`, err);
          resolve();
        },
      );
    });
  }

  private placeGroup(
    group: THREE.Group,
    cfg: LocationCfg,
    anchorX: number,
    anchorZ: number,
  ): void {
    // ── 1. Compute pre-scale bounding box ─────────────────────────────────
    const preBbox = new THREE.Box3().setFromObject(group);
    const preSize = new THREE.Vector3();
    preBbox.getSize(preSize);
    const preRadius = Math.max(preSize.x, preSize.z) * 0.5;

    // ── 2. Scale to target footprint ──────────────────────────────────────
    const scaleFactor = preRadius > 0.001 ? cfg.targetRadius / preRadius : 1;
    group.scale.setScalar(scaleFactor);
    group.updateMatrixWorld(true);

    // ── 3. Terrain-snap: 5×5 ground sample grid → median Y ────────────────
    const step     = cfg.targetRadius * 0.35;
    const samples: number[] = [];
    for (let gi = -2; gi <= 2; gi++) {
      for (let gj = -2; gj <= 2; gj++) {
        samples.push(groundY(anchorX + gi * step, anchorZ + gj * step));
      }
    }
    samples.sort((a, b) => a - b);
    const medianY = samples[Math.floor(samples.length / 2)];

    // ── 4. Compute post-scale bbox and position group ─────────────────────
    const bbox   = new THREE.Box3().setFromObject(group);
    const centerX = (bbox.min.x + bbox.max.x) * 0.5;
    const centerZ = (bbox.min.z + bbox.max.z) * 0.5;

    group.position.set(
      anchorX - centerX,
      medianY - bbox.min.y,
      anchorZ - centerZ,
    );

    // ── 5. Per-mesh processing ────────────────────────────────────────────
    group.updateMatrixWorld(true);

    group.traverse(obj => {
      if (obj instanceof THREE.SkinnedMesh) return;
      if (!(obj instanceof THREE.Mesh))    return;

      const geo = obj.geometry;
      if (!geo.attributes.position || geo.attributes.position.count < 3) return;

      // Shadows
      obj.castShadow    = true;
      obj.receiveShadow = true;

      // Layer membership
      obj.layers.enable(LAYERS.WORLD);

      const nameLow = (obj.name + ' ' + (obj.parent?.name ?? '')).toLowerCase();

      // Floor meshes also join GROUND so the player's foot-raycast hits them.
      if (FLOOR_KW.some(k => nameLow.includes(k))) {
        obj.layers.enable(LAYERS.GROUND);
      }

      // Material fixes — improve IBL reception and clamp emissive.
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.envMapIntensity = 0.6;
          if (mat.emissiveIntensity > 2) mat.emissiveIntensity = 2;
          mat.needsUpdate = true;
        }
      }

      // BVH — build only if not already computed.
      const extGeo = geo as THREE.BufferGeometry & { boundsTree?: unknown };
      if (!extGeo.boundsTree) {
        extGeo.computeBoundsTree?.();
      }

      // ── Tag breakable walls / ceilings ─────────────────────────────────
      if (WALL_KW.some(k => nameLow.includes(k))) {
        const isCeiling = nameLow.includes('ceil') || nameLow.includes('roof');
        obj.userData.hp              = isCeiling ? 80 : 60;
        obj.userData.maxHp           = obj.userData.hp;
        obj.userData.material        = this.guessMaterialType(obj);
        obj.userData.breakableLocId  = cfg.id;
        this.breakableMeshes.push(obj);
      }

      // ── Tag door proxies ───────────────────────────────────────────────
      if (DOOR_KW.some(k => nameLow.includes(k))) {
        const worldPos = new THREE.Vector3();
        obj.getWorldPosition(worldPos);

        // Use mesh local +Z (outward door face) transformed to world space.
        const fwd = new THREE.Vector3(0, 0, 1).transformDirection(obj.matrixWorld);

        this.doorProxies.push({
          mesh:          obj,
          worldPosition: worldPos,
          normalDir:     fwd,
          locationId:    cfg.id,
        });
      }
    });

    this.scene.add(group);
    this.rootGroups.push(group);

    console.info(
      `[GLBLocationSystem] "${cfg.id}" → anchor(${anchorX.toFixed(0)},${anchorZ.toFixed(0)})` +
      `  scale=${scaleFactor.toFixed(3)}  groundY=${medianY.toFixed(1)}`,
    );
  }

  /**
   * Guess whether a mesh is wood or metal from its primary material colour.
   * Warm/brown → wood; cool/grey → metal.
   */
  private guessMaterialType(mesh: THREE.Mesh): 'wood' | 'metal' {
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return 'wood';

    const hsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(hsl);
    // Low saturation + low lightness → metallic grey
    return hsl.s < 0.18 && hsl.l < 0.40 ? 'metal' : 'wood';
  }
}
