import * as THREE from 'three';
import { TerrainBuilder, ArenaMarkers, sampleTerrainHeight, WORLD } from './TerrainBuilder';
import { WorldChunkManager } from './world/WorldChunkManager';
import { WaterPlane } from './world/WaterPlane';
import { FeaturePlacer } from './world/FeaturePlacer';
import { RoadSystem } from './world/RoadSystem';
import { GLBLocationSystem, DoorProxy } from './world/GLBLocationSystem';
import type { AssetManager } from './AssetManager';
import { LAYERS } from './Layers';

export class SceneBuilder {
  scene: THREE.Scene;
  assets: AssetManager;

  private sharedPillarGeo: THREE.CylinderGeometry;
  private sharedPillarMat: THREE.MeshStandardMaterial;
  private sharedRockMat: THREE.MeshStandardMaterial;

  private terrain: TerrainBuilder;
  private chunks: WorldChunkManager;
  private water: WaterPlane;
  private features: FeaturePlacer;
  private roads: RoadSystem;
  private markers: ArenaMarkers;
  private glbLocations?: GLBLocationSystem;
  /** Resolves when all 4 GLBs have finished loading (or failed). */
  private glbLocationsReady?: Promise<void>;

  /** The shadow-casting key light. Repositioned each frame. */
  private sun!: THREE.DirectionalLight;
  private sunOffset = new THREE.Vector3(100, 160, 100);

  constructor(scene: THREE.Scene, assets: AssetManager) {
    this.scene = scene;
    this.assets = assets;

    this.sharedPillarGeo = new THREE.CylinderGeometry(0.7, 0.9, 8, 12);
    this.sharedPillarMat = new THREE.MeshStandardMaterial({
      map: assets.getTexture('wall_albedo') ?? undefined,
      normalMap: assets.getTexture('wall_normal') ?? undefined,
      roughnessMap: assets.getTexture('wall_roughness') ?? undefined,
      color: 0x6a6a78,
      roughness: 0.9,
      metalness: 0.05,
      envMapIntensity: 0.7,
    });
    this.sharedRockMat = new THREE.MeshStandardMaterial({
      color: 0x555566,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.5,
    });

    this.terrain  = new TerrainBuilder(scene, assets);
    this.chunks   = new WorldChunkManager(scene);
    this.water    = new WaterPlane(scene);
    this.features = new FeaturePlacer(scene);
    this.roads    = new RoadSystem(scene);
    this.markers  = new ArenaMarkers(scene);
  }

  async buildEnvironment(): Promise<void> {
    this.addLights();
    this.terrain.build();
    // Seed the 7×7 chunk grid around origin
    this.chunks.update(0, 0);
    this.markers.build();
    this.addFog();
    this.addSkyDome();
    this.addDungeonElements();
    this.addTorches();
    // World features (settlements, caves, outposts)
    this.features.buildAll();
    // Spline roads between settlements (A* + CatmullRom, runs once)
    this.roads.buildAll();
    // Load GLB world locations and await completion so all 4 are visible
    // when the game starts. Progress is reported explicitly at 0.025 per
    // GLB (~0.10 total) via the shared AssetManager onProgress callback.
    this.glbLocations = new GLBLocationSystem(
      this.scene,
      this.assets.getLoadingManager(),
    );
    // Progress flows through the shared LoadingManager (no separate callback
    // needed — that avoids any numeric regression in the loading UI).
    this.glbLocationsReady = this.glbLocations.loadAll(import.meta.env.BASE_URL);
    await this.glbLocationsReady;

    // Sanity check: warn if no door/breakable meshes found (likely a naming mismatch).
    const doors     = this.glbLocations.getDoorProxies();
    const breakable = this.glbLocations.getBreakableMeshes();
    if (doors.length === 0)     console.warn('[SceneBuilder] GLB locations loaded but no door proxies found — check mesh names.');
    if (breakable.length === 0) console.warn('[SceneBuilder] GLB locations loaded but no breakable meshes found — check mesh names.');
  }

  /**
   * Resolves when all GLB location assets have finished loading (or failed).
   * Door and breakable-wall proxies are valid after this resolves.
   */
  whenGLBsReady(): Promise<void> {
    return this.glbLocationsReady ?? Promise.resolve();
  }

  /** For InteriorPortalSystem — valid after whenGLBsReady() resolves. */
  getDoorProxies(): DoorProxy[] {
    return this.glbLocations?.getDoorProxies() ?? [];
  }

  /** For BreakableWallSystem — valid after whenGLBsReady() resolves. */
  getBreakableMeshes(): THREE.Mesh[] {
    return this.glbLocations?.getBreakableMeshes() ?? [];
  }

  /**
   * Repositions sun + shadow frustum to track the player.
   * Also updates water shader time + camera position.
   */
  followPlayer(playerX: number, playerY: number, playerZ: number) {
    if (!this.sun) return;
    this.sun.target.position.set(playerX, playerY, playerZ);
    this.sun.target.updateMatrixWorld();
    this.sun.position.set(
      playerX + this.sunOffset.x,
      playerY + this.sunOffset.y,
      playerZ + this.sunOffset.z,
    );
  }

  updateStreaming(playerX: number, playerZ: number) {
    this.chunks.update(playerX, playerZ);
    // Distance-based visibility toggle for large world-location GLBs
    this.glbLocations?.update(playerX, playerZ);
  }

  /** Public terrain sampler for other systems (player Y-snap, prop placement). */
  getTerrainHeight(x: number, z: number): number {
    return sampleTerrainHeight(x, z);
  }

  /**
   * Cinematic three-point dungeon lighting:
   *  - KEY (warm sun): high-angle directional, casts shadows
   *  - FILL (cool moonlight): low-angle directional, no shadows, softens shadow side
   *  - RIM (violet backlight): catches silhouettes from behind
   *  - HEMI: subtle sky/ground tint
   *  - AMBIENT: minimal floor for total darkness prevention
   */
  private addLights() {
    const ambient = new THREE.AmbientLight(0x1a1a2e, 0.35);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x4477aa, 0x1a1208, 0.45);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);

    // KEY: warm sun. Both the light and its target follow the player at
    // runtime (see `followPlayer()`), so the shadow camera frustum stays
    // centred on the action — without this, shadows vanish as soon as
    // the player walks past ±70m.
    const sun = new THREE.DirectionalLight(0xffb070, 1.6);
    sun.position.set(50, 80, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -70;
    sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 70;
    sun.shadow.camera.bottom = -70;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 4;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    // FILL: cool moon, opposite side, no shadows (cheap)
    const fill = new THREE.DirectionalLight(0x6688cc, 0.55);
    fill.position.set(-40, 50, -30);
    this.scene.add(fill);

    // RIM: violet backlight from behind for silhouette pop
    const rim = new THREE.DirectionalLight(0x7744aa, 0.6);
    rim.position.set(0, 30, -80);
    this.scene.add(rim);
  }

  private addFog() {
    // For the open world (DRAW_DISTANCE = 800 m), use a gentle fog so distant
    // terrain is still visible but the world edge is hidden.
    const density = 0.0018;
    this.scene.fog = new THREE.FogExp2(0x0b1020, density);
    this.scene.background = new THREE.Color(0x0b1020);
  }

  private addSkyDome() {
    // Large sky dome to cover the 4-mile world
    const SKY_R = 4000;
    const skyGeo = new THREE.SphereGeometry(SKY_R, 32, 16);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x0a0a2e, side: THREE.BackSide });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const starCount = 1200;
    const starGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const r = SKY_R * 0.95;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = Math.abs(r * Math.cos(phi));
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const brightness = 0.5 + Math.random() * 0.5;
      colors[i * 3] = brightness;
      colors[i * 3 + 1] = brightness;
      colors[i * 3 + 2] = brightness * (0.8 + Math.random() * 0.2);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({ size: 0.6, vertexColors: true, sizeAttenuation: true });
    this.scene.add(new THREE.Points(starGeo, starMat));
  }

  private addDungeonElements() {
    const pillarPositions = [
      { x: 22, z: 0 }, { x: -22, z: 0 },
      { x: 0, z: 22 }, { x: 0, z: -22 },
      { x: 16, z: 16 }, { x: -16, z: 16 },
      { x: 16, z: -16 }, { x: -16, z: -16 },
    ];

    const capGeo = new THREE.BoxGeometry(1.6, 0.5, 1.6);

    pillarPositions.forEach(pos => {
      const pillar = new THREE.Mesh(this.sharedPillarGeo, this.sharedPillarMat);
      pillar.position.set(pos.x, 4, pos.z);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      pillar.layers.enable(LAYERS.WORLD);
      this.scene.add(pillar);

      const cap = new THREE.Mesh(capGeo, this.sharedPillarMat);
      cap.position.set(pos.x, 8.25, pos.z);
      cap.castShadow = true;
      cap.layers.enable(LAYERS.WORLD);
      this.scene.add(cap);
    });
  }

  private addTrees() {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.95, envMapIntensity: 0.4 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1a4d2e, roughness: 0.9, envMapIntensity: 0.5 });

    for (let i = 0; i < 90; i++) {
      const angle = Math.random() * Math.PI * 2;
      // Densely scatter trees across the starter zone (visible draw range).
      const r = WORLD.HILL_FALLOFF_START + 8 + Math.random() * (WORLD.STARTER_RADIUS - WORLD.HILL_FALLOFF_START - 8);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const yBase = sampleTerrainHeight(x, z);
      const h = 8 + Math.random() * 12;

      const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, h, 6);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(x, yBase + h / 2, z);
      trunk.castShadow = true;
      trunk.layers.enable(LAYERS.WORLD);
      this.scene.add(trunk);

      for (let j = 0; j < 3; j++) {
        const fr = (3 - j) * 2.5;
        const folGeo = new THREE.ConeGeometry(fr, 4, 7);
        const foliage = new THREE.Mesh(folGeo, foliageMat);
        foliage.position.set(x, yBase + h - 2 + j * 2.5, z);
        foliage.castShadow = true;
        this.scene.add(foliage);
      }
    }
  }

  private addRocks() {
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = WORLD.ARENA_RADIUS + 4 + Math.random() * (WORLD.STARTER_RADIUS - WORLD.ARENA_RADIUS - 4);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const yBase = sampleTerrainHeight(x, z);
      const scale = 0.5 + Math.random() * 2;
      const rockGeo = new THREE.DodecahedronGeometry(scale, 0);
      const rock = new THREE.Mesh(rockGeo, this.sharedRockMat);
      rock.position.set(x, yBase + scale * 0.4, z);
      rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      rock.castShadow = true;
      rock.receiveShadow = true;
      rock.layers.enable(LAYERS.WORLD);
      this.scene.add(rock);
    }
  }

  private addTorches() {
    const torchPositions = [
      { x: 25, z: 0 }, { x: -25, z: 0 },
      { x: 0, z: 25 }, { x: 0, z: -25 },
      { x: 18, z: 18 }, { x: -18, z: 18 },
      { x: 18, z: -18 }, { x: -18, z: -18 },
    ];

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.95 });
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.5, 6);
    const headGeo = new THREE.CylinderGeometry(0.12, 0.08, 0.3, 6);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x555544, roughness: 0.85, metalness: 0.1 });
    const flameGeo = new THREE.ConeGeometry(0.12, 0.4, 6);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8822 });

    torchPositions.forEach(pos => {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(pos.x, 1.25, pos.z);
      this.scene.add(pole);

      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(pos.x, 2.65, pos.z);
      this.scene.add(head);

      // Higher intensity, physically-correct decay=2 already, longer reach
      const light = new THREE.PointLight(0xff7733, 4.5, 18, 2);
      light.position.set(pos.x, 3, pos.z);
      light.castShadow = false;
      this.scene.add(light);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(pos.x, 3.0, pos.z);
      flame.userData.isFlame = true;
      flame.userData.baseY = 3.0;
      this.scene.add(flame);
    });
  }

  animateFlames(time: number) {
    // Arena torches
    this.scene.traverse((obj) => {
      if (obj.userData.isFlame) {
        obj.position.y = obj.userData.baseY + Math.sin(time * 8 + obj.position.x) * 0.05;
        obj.scale.y = 0.8 + Math.sin(time * 10 + obj.position.z) * 0.2;
        obj.rotation.y = time * 3;
      }
    });
    // World campfires / outpost torches
    this.features.animateFlames(time);
  }

  /** Update water + terrain shaders each frame. */
  updateWater(time: number, camPos: THREE.Vector3) {
    this.water.update(time, camPos);
    this.chunks.updateShader(time, camPos);
  }

  dispose() {
    this.sharedPillarGeo.dispose();
    this.sharedPillarMat.dispose();
    this.sharedRockMat.dispose();
    this.terrain.dispose();
    this.chunks.dispose();
    this.water.dispose();
    this.features.dispose();
    this.roads.dispose();
    this.markers.dispose();
    this.glbLocations?.dispose();
  }
}
