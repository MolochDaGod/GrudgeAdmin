import * as THREE from 'three';
import { TerrainBuilder, ArenaMarkers, sampleTerrainHeight, WORLD } from './TerrainBuilder';

export class SceneBuilder {
  scene: THREE.Scene;

  private sharedPillarGeo: THREE.CylinderGeometry;
  private sharedPillarMat: THREE.MeshStandardMaterial;
  private sharedRockMat: THREE.MeshStandardMaterial;

  private terrain: TerrainBuilder;
  private markers: ArenaMarkers;
  private textureLoader = new THREE.TextureLoader();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.sharedPillarGeo = new THREE.CylinderGeometry(0.7, 0.9, 8, 8);
    this.sharedPillarMat = new THREE.MeshStandardMaterial({
      map: this.loadTiled('/textures/horror/wall_albedo.jpg', 1, 2),
      normalMap: this.loadLinear('/textures/horror/wall_normal.png', 1, 2),
      roughnessMap: this.loadLinear('/textures/horror/wall_roughness.jpg', 1, 2),
      color: 0x6a6a78,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.sharedRockMat = new THREE.MeshStandardMaterial({ color: 0x555566, roughness: 0.9, metalness: 0.02 });

    this.terrain = new TerrainBuilder(scene);
    this.markers = new ArenaMarkers(scene);
  }

  private loadTiled(url: string, rx: number, ry: number): THREE.Texture {
    const t = this.textureLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private loadLinear(url: string, rx: number, ry: number): THREE.Texture {
    const t = this.textureLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return t;
  }

  buildEnvironment() {
    this.addLights();
    this.terrain.build();
    this.markers.build();
    this.addFog();
    this.addSkyDome();
    this.addDungeonElements();
    this.addTrees();
    this.addRocks();
    this.addTorches();
  }

  /** Public terrain sampler for other systems (player Y-snap, prop placement). */
  getTerrainHeight(x: number, z: number): number {
    return sampleTerrainHeight(x, z);
  }

  private addLights() {
    const ambient = new THREE.AmbientLight(0x1a1a2e, 0.6);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x1a2244, 0x0a1a0a, 0.5);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffa95c, 1.2);
    sun.position.set(50, 80, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 300;
    sun.shadow.camera.left = -80;
    sun.shadow.camera.right = 80;
    sun.shadow.camera.top = 80;
    sun.shadow.camera.bottom = -80;
    sun.shadow.bias = -0.0003;
    this.scene.add(sun);

    const backLight = new THREE.DirectionalLight(0x3344aa, 0.4);
    backLight.position.set(-30, 40, -50);
    this.scene.add(backLight);
  }

  private addFog() {
    this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.008);
    this.scene.background = new THREE.Color(0x0a0a1a);
  }

  private addSkyDome() {
    const skyGeo = new THREE.SphereGeometry(WORLD.SIZE * 2, 32, 16);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x0a0a2e, side: THREE.BackSide });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const starCount = 1200;
    const starGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const r = WORLD.SIZE * 1.9;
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
    // Pillars at the inner ring of the arena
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
      this.scene.add(pillar);

      const cap = new THREE.Mesh(capGeo, this.sharedPillarMat);
      cap.position.set(pos.x, 8.25, pos.z);
      cap.castShadow = true;
      this.scene.add(cap);
    });
  }

  private addTrees() {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.95 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1a4d2e, roughness: 0.9 });

    for (let i = 0; i < 90; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = WORLD.HILL_FALLOFF_START + 8 + Math.random() * (WORLD.SIZE * 0.85 - WORLD.HILL_FALLOFF_START);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const yBase = sampleTerrainHeight(x, z);
      const h = 8 + Math.random() * 12;

      const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, h, 6);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(x, yBase + h / 2, z);
      trunk.castShadow = true;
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
      const r = WORLD.ARENA_RADIUS + 4 + Math.random() * (WORLD.SIZE * 0.7 - WORLD.ARENA_RADIUS);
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

      const light = new THREE.PointLight(0xff6620, 3, 14, 2);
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
    this.scene.traverse((obj) => {
      if (obj.userData.isFlame) {
        obj.position.y = obj.userData.baseY + Math.sin(time * 8 + obj.position.x) * 0.05;
        obj.scale.y = 0.8 + Math.sin(time * 10 + obj.position.z) * 0.2;
        obj.rotation.y = time * 3;
      }
    });
  }

  dispose() {
    this.sharedPillarGeo.dispose();
    this.sharedPillarMat.dispose();
    this.sharedRockMat.dispose();
    this.terrain.dispose();
    this.markers.dispose();
  }
}
