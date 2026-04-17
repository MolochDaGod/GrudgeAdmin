import * as THREE from 'three';

/**
 * Authoritative world dimensions. All other systems should reference these.
 * The world is a square centered on origin (0, 0, 0).
 */
export const WORLD = {
  /** Half-extent of the entire terrain plane (full size = 2 * SIZE). */
  SIZE: 200,
  /** Radius of the flat playable arena (kept walkable, no hills inside). */
  ARENA_RADIUS: 28,
  /** Radius where hills start at zero and ramp up smoothly (>= ARENA_RADIUS). */
  HILL_FALLOFF_START: 32,
  /** Maximum hill height in world units. */
  HILL_HEIGHT: 6,
  /** Subdivisions across the whole terrain (resolution of the heightmap). */
  SEGMENTS: 200,
  /** Y-coordinate of the floor inside the arena (always 0). */
  FLOOR_Y: 0,
} as const;

/**
 * Layered noise function. Cheap, deterministic, no external libs.
 * Combines multiple sin/cos waves at different frequencies to simulate
 * fbm-style rolling hills.
 */
function heightAt(x: number, z: number): number {
  const n1 = Math.sin(x * 0.025) * Math.cos(z * 0.022) * 1.0;
  const n2 = Math.sin(x * 0.06 + z * 0.04) * 0.55;
  const n3 = Math.cos(x * 0.013 - z * 0.018) * 1.4;
  const n4 = Math.sin(x * 0.09 - z * 0.07) * 0.25;
  return (n1 + n2 + n3 + n4) * 0.5; // normalized to roughly [-1.5, 1.5]
}

/**
 * Sample the terrain height at any world (x, z). Used by other systems
 * (e.g. asset placement) to plant trees/rocks on top of the hills cleanly.
 *
 * Returns 0 inside the arena, ramps up smoothly outside.
 */
export function sampleTerrainHeight(x: number, z: number): number {
  const dist = Math.sqrt(x * x + z * z);
  if (dist <= WORLD.ARENA_RADIUS) return 0;

  // smoothstep falloff between ARENA_RADIUS and HILL_FALLOFF_START + buffer
  const start = WORLD.HILL_FALLOFF_START;
  const end = start + 12;
  const tRaw = THREE.MathUtils.clamp((dist - WORLD.ARENA_RADIUS) / (end - WORLD.ARENA_RADIUS), 0, 1);
  const t = tRaw * tRaw * (3 - 2 * tRaw); // smoothstep

  return heightAt(x, z) * WORLD.HILL_HEIGHT * t;
}

export class TerrainBuilder {
  scene: THREE.Scene;
  groundMesh: THREE.Mesh | null = null;
  arenaMesh: THREE.Mesh | null = null;
  textureLoader: THREE.TextureLoader;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.textureLoader = new THREE.TextureLoader();
  }

  /**
   * Build the full terrain: rolling hills outside the arena, flat plate inside.
   * Applies the horror-pack stone floor texture to both layers, tiled.
   */
  build() {
    this.buildHills();
    this.buildArena();
    this.buildArenaRim();
  }

  private loadTiledTexture(url: string, repeat: number): THREE.Texture {
    const tex = this.textureLoader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private loadLinearTiledTexture(url: string, repeat: number): THREE.Texture {
    const tex = this.textureLoader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    return tex;
  }

  private buildHills() {
    const size = WORLD.SIZE * 2;
    const geo = new THREE.PlaneGeometry(size, size, WORLD.SEGMENTS, WORLD.SEGMENTS);

    const positions = geo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getY(i); // pre-rotation: PlaneGeometry's Y becomes world Z
      positions.setZ(i, sampleTerrainHeight(x, z));
    }
    positions.needsUpdate = true;
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: this.loadTiledTexture('/textures/horror/floor_albedo.jpg', 60),
      normalMap: this.loadLinearTiledTexture('/textures/horror/floor_normal.png', 60),
      roughnessMap: this.loadLinearTiledTexture('/textures/horror/floor_roughness.jpg', 60),
      color: 0x6a7a55,
      roughness: 1.0,
      metalness: 0.0,
    });

    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.groundMesh = ground;
  }

  private buildArena() {
    const geo = new THREE.CircleGeometry(WORLD.ARENA_RADIUS, 96);
    const mat = new THREE.MeshStandardMaterial({
      map: this.loadTiledTexture('/textures/horror/floor_albedo.jpg', 12),
      normalMap: this.loadLinearTiledTexture('/textures/horror/floor_normal.png', 12),
      roughnessMap: this.loadLinearTiledTexture('/textures/horror/floor_roughness.jpg', 12),
      color: 0x9a9088,
      roughness: 0.95,
      metalness: 0.05,
    });
    const arena = new THREE.Mesh(geo, mat);
    arena.rotation.x = -Math.PI / 2;
    arena.position.y = 0.02; // slightly above hills to avoid z-fighting
    arena.receiveShadow = true;
    this.scene.add(arena);
    this.arenaMesh = arena;
  }

  private buildArenaRim() {
    // Stone rim around the arena perimeter
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.loadTiledTexture('/textures/horror/wall_albedo.jpg', 1),
      roughness: 0.9,
      metalness: 0.05,
      color: 0x6a6a72,
    });
    const stoneGeo = new THREE.BoxGeometry(2.4, 0.45, 1.6);
    const ringSegments = 36;
    for (let i = 0; i < ringSegments; i++) {
      const angle = (i / ringSegments) * Math.PI * 2;
      const r = WORLD.ARENA_RADIUS + 0.5;
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.position.set(Math.cos(angle) * r, 0.22, Math.sin(angle) * r);
      stone.rotation.y = angle + Math.PI / 2;
      stone.castShadow = true;
      stone.receiveShadow = true;
      this.scene.add(stone);
    }
  }

  dispose() {
    if (this.groundMesh) {
      this.groundMesh.geometry.dispose();
      (this.groundMesh.material as THREE.Material).dispose();
    }
    if (this.arenaMesh) {
      this.arenaMesh.geometry.dispose();
      (this.arenaMesh.material as THREE.Material).dispose();
    }
  }
}

/**
 * World-axis gizmo and corner coordinate markers. Helps the player & developer
 * see exactly where they are in the world.
 */
export class ArenaMarkers {
  scene: THREE.Scene;
  group: THREE.Group;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
  }

  build() {
    this.addCardinalPillars();
    this.addCenterMarker();
    this.addAxisGizmo();
  }

  /** Tall colored pillars at N/S/E/W edges of the arena, color-coded. */
  private addCardinalPillars() {
    const r = WORLD.ARENA_RADIUS - 0.5;
    const cardinals: { x: number; z: number; color: number; label: string }[] = [
      { x: 0, z: -r, color: 0xff4444, label: 'N' },  // North = -Z (red)
      { x: 0, z: r, color: 0x4488ff, label: 'S' },   // South = +Z (blue)
      { x: r, z: 0, color: 0x44ff66, label: 'E' },   // East = +X (green)
      { x: -r, z: 0, color: 0xffcc44, label: 'W' },  // West = -X (yellow)
    ];

    for (const c of cardinals) {
      const pillarGeo = new THREE.CylinderGeometry(0.18, 0.22, 5.0, 10);
      const pillarMat = new THREE.MeshStandardMaterial({
        color: c.color,
        emissive: c.color,
        emissiveIntensity: 0.6,
        roughness: 0.4,
      });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(c.x, 2.5, c.z);
      pillar.castShadow = true;
      this.group.add(pillar);

      // crowning point light
      const light = new THREE.PointLight(c.color, 1.4, 8);
      light.position.set(c.x, 5.2, c.z);
      this.group.add(light);

      // floating cap orb
      const capGeo = new THREE.SphereGeometry(0.35, 12, 12);
      const cap = new THREE.Mesh(capGeo, pillarMat);
      cap.position.set(c.x, 5.4, c.z);
      this.group.add(cap);

      // text label sprite
      const labelSprite = makeTextSprite(c.label, c.color);
      labelSprite.position.set(c.x, 6.3, c.z);
      labelSprite.scale.set(2, 1, 1);
      this.group.add(labelSprite);
    }
  }

  /** Glowing origin ring at (0, 0, 0). */
  private addCenterMarker() {
    const ringGeo = new THREE.RingGeometry(1.0, 1.3, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffcc44,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.group.add(ring);

    // central beacon
    const beaconGeo = new THREE.ConeGeometry(0.25, 1.2, 8);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffcc44,
      emissive: 0xffaa22,
      emissiveIntensity: 0.8,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 0.6, 0);
    this.group.add(beacon);
  }

  /** XYZ axis gizmo (small, near origin). */
  private addAxisGizmo() {
    const axes = new THREE.AxesHelper(3);
    axes.position.y = 0.06;
    this.group.add(axes);
  }

  dispose() {
    this.scene.remove(this.group);
  }
}

/**
 * Build a billboarded text sprite (used for cardinal direction labels).
 */
function makeTextSprite(text: string, colorHex: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#' + colorHex.toString(16).padStart(6, '0');
  ctx.font = 'bold 48px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 6;
  ctx.fillText(text, 64, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  return new THREE.Sprite(mat);
}
