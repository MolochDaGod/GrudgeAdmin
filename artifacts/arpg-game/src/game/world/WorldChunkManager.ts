/**
 * WorldChunkManager — streams 4-mile terrain around the player.
 *
 * Improvements over TerrainChunkManager:
 *   • worldHeight() replaces simple sine noise
 *   • Vertex colours encode biome (no texture atlas needed)
 *   • Instanced trees spawned per chunk based on forest biome coverage
 *   • BVH built per chunk for fast ground raycasting
 */

import * as THREE from 'three';
import { LAYERS } from '../Layers';
import { worldHeight, getBiome, getBiomeColor, isWater, isForestBiome } from './WorldGen';
import { createBiomeTerrainMaterial, updateTerrainUniforms } from './BiomeTerrainMaterial';
import { getResourceSystem } from './ResourceSystem';

const CHUNK_SIZE  = 256;        // metres per side
const CHUNK_RES   = 64;         // quad segments per side  (4 m vertex spacing)
const KEEP_RADIUS = 3;          // 7×7 = 49 resident chunks  ~896 m view

type WithBVH = THREE.BufferGeometry & { computeBoundsTree?: () => void };

interface ChunkEntry {
  cx: number;
  cz: number;
  terrain: THREE.Mesh;
  trees: THREE.InstancedMesh | null;
}

// ─── Shared materials ─────────────────────────────────────────────────────────

const terrainMat = createBiomeTerrainMaterial();

const trunkMat = new THREE.MeshStandardMaterial({
  color: 0x3d2b1f,
  roughness: 0.95,
  envMapIntensity: 0.3,
});

const foliageMat = new THREE.MeshStandardMaterial({
  color: 0x1a4028,
  roughness: 0.9,
  envMapIntensity: 0.4,
});

// ─── Shared tree geometries ────────────────────────────────────────────────────

const _trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 7, 6);
const _folGeo   = new THREE.ConeGeometry(4, 9, 7);

// ─── Manager ─────────────────────────────────────────────────────────────────

export class WorldChunkManager {
  private scene: THREE.Scene;
  private chunks: Map<string, ChunkEntry> = new Map();
  private lastCx = Number.POSITIVE_INFINITY;
  private lastCz = Number.POSITIVE_INFINITY;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /** Call every frame with elapsed time + camera world position. */
  updateShader(time: number, cameraPos: THREE.Vector3) {
    updateTerrainUniforms(time, cameraPos);
  }

  update(playerX: number, playerZ: number) {
    const cx = Math.floor(playerX / CHUNK_SIZE);
    const cz = Math.floor(playerZ / CHUNK_SIZE);
    if (cx === this.lastCx && cz === this.lastCz) return;
    this.lastCx = cx;
    this.lastCz = cz;

    // Load new chunks
    for (let dz = -KEEP_RADIUS; dz <= KEEP_RADIUS; dz++) {
      for (let dx = -KEEP_RADIUS; dx <= KEEP_RADIUS; dx++) {
        const key = `${cx + dx},${cz + dz}`;
        if (!this.chunks.has(key)) this.loadChunk(cx + dx, cz + dz);
      }
    }

    // Evict distant chunks
    for (const [key, entry] of this.chunks) {
      if (Math.abs(entry.cx - cx) > KEEP_RADIUS || Math.abs(entry.cz - cz) > KEEP_RADIUS) {
        this.evictChunk(key, entry);
      }
    }
  }

  private loadChunk(cx: number, cz: number) {
    // World-space centre of this chunk
    const baseX = cx * CHUNK_SIZE + CHUNK_SIZE * 0.5;
    const baseZ = cz * CHUNK_SIZE + CHUNK_SIZE * 0.5;

    // ── Terrain geometry ──────────────────────────────────────────────────────
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_RES, CHUNK_RES);
    const pos    = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    // Forest detection for tree placement
    let forestCount = 0;
    const forestSlots: Array<{ lx: number; lz: number; h: number }> = [];

    for (let i = 0; i < pos.count; i++) {
      // PlaneGeometry lies in local XY; after rotation.x = -π/2:
      //   local Y  → world –Z    local X → world +X
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const wx = baseX + lx;
      const wz = baseZ - ly;
      const h  = worldHeight(wx, wz);
      pos.setZ(i, h);

      const biome = getBiome(h);
      const [r, g, b] = getBiomeColor(biome);
      colors[i * 3]     = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;

      // Collect potential forest sites (every 8th vertex to thin it out)
      if (!isWater(biome) && isForestBiome(biome) && (i % 8 === 0)) {
        forestSlots.push({ lx, lz: -ly, h });
        forestCount++;
      }
    }

    pos.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    (geo as WithBVH).computeBoundsTree?.();

    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.set(baseX, 0, baseZ);
    terrain.receiveShadow = true;
    terrain.castShadow    = false;
    terrain.layers.enable(LAYERS.WORLD);
    terrain.layers.enable(LAYERS.GROUND);
    this.scene.add(terrain);

    // ── Trees ─────────────────────────────────────────────────────────────────
    let trees: THREE.InstancedMesh | null = null;
    const treeCount = Math.min(forestSlots.length, 60);

    if (treeCount > 0) {
      const trunkInst = new THREE.InstancedMesh(_trunkGeo, trunkMat, treeCount);
      const folInst   = new THREE.InstancedMesh(_folGeo,   foliageMat, treeCount);
      trunkInst.castShadow = true;
      folInst.castShadow   = true;

      const dummy = new THREE.Object3D();
      // Subsample forest slots
      const step = Math.max(1, Math.floor(forestSlots.length / treeCount));
      let placed = 0;

      for (let si = 0; si < forestSlots.length && placed < treeCount; si += step) {
        const slot = forestSlots[si];
        const wx = baseX + slot.lx;
        const wz = baseZ + slot.lz;
        const scale = 0.7 + Math.random() * 0.6;
        const h = slot.h;

        dummy.position.set(wx, h + 3.5 * scale, wz);
        dummy.scale.set(scale, scale, scale);
        dummy.rotation.y = Math.random() * Math.PI * 2;
        dummy.updateMatrix();
        trunkInst.setMatrixAt(placed, dummy.matrix);

        dummy.position.set(wx, h + 7 * scale + 4.5 * scale * 0.5, wz);
        dummy.updateMatrix();
        folInst.setMatrixAt(placed, dummy.matrix);
        placed++;
      }

      trunkInst.count = placed;
      folInst.count   = placed;
      trunkInst.instanceMatrix.needsUpdate = true;
      folInst.instanceMatrix.needsUpdate   = true;

      this.scene.add(trunkInst);
      this.scene.add(folInst);

      // Group via userData so we can clean up both later
      (trunkInst as any)._pairFoliage = folInst;
      trees = trunkInst;
    }

    // Seed harvestable resource nodes for this chunk (safe no-op if duplicate).
    try { getResourceSystem().seedChunk(cx, cz, CHUNK_SIZE); } catch { /* scene not ready */ }

    const key = `${cx},${cz}`;
    this.chunks.set(key, { cx, cz, terrain, trees });
  }

  private evictChunk(key: string, entry: ChunkEntry) {
    this.scene.remove(entry.terrain);
    entry.terrain.geometry.dispose();
    if (entry.trees) {
      const foliage = (entry.trees as any)._pairFoliage as THREE.InstancedMesh | undefined;
      if (foliage) this.scene.remove(foliage);
      // Don't dispose _trunkGeo / _folGeo — shared across all chunks
      this.scene.remove(entry.trees);
    }
    this.chunks.delete(key);
  }

  dispose() {
    for (const [key, entry] of this.chunks) this.evictChunk(key, entry);
    terrainMat.dispose();
    trunkMat.dispose();
    foliageMat.dispose();
    _trunkGeo.dispose();
    _folGeo.dispose();
  }
}
