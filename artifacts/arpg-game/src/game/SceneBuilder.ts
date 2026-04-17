import * as THREE from 'three';

export class SceneBuilder {
  scene: THREE.Scene;

  private sharedPillarGeo: THREE.CylinderGeometry;
  private sharedPillarMat: THREE.MeshStandardMaterial;
  private sharedRockMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.sharedPillarGeo = new THREE.CylinderGeometry(0.7, 0.9, 8, 8);
    this.sharedPillarMat = new THREE.MeshStandardMaterial({ color: 0x44455a, roughness: 0.88, metalness: 0.05 });
    this.sharedRockMat = new THREE.MeshStandardMaterial({ color: 0x555566, roughness: 0.9, metalness: 0.02 });
  }

  buildEnvironment() {
    this.addLights();
    this.addGround();
    this.addFog();
    this.addSkyDome();
    this.addDungeonElements();
    this.addTrees();
    this.addRocks();
    this.addTorches();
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
    const skyGeo = new THREE.SphereGeometry(400, 32, 16);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x0a0a2e, side: THREE.BackSide });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const starCount = 1200;
    const starGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const r = 380;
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

  private addGround() {
    const groundGeo = new THREE.PlaneGeometry(400, 400, 80, 80);
    const positions = groundGeo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const dist = Math.sqrt(x * x + z * z);
      if (dist > 15) {
        positions.setY(i,
          Math.sin(x * 0.08) * Math.cos(z * 0.06) * 2 +
          Math.sin(x * 0.02 + z * 0.03) * 3
        );
      }
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({ color: 0x1a3320, roughness: 0.95, metalness: 0.0 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const arenaGeo = new THREE.CircleGeometry(30, 64);
    const arenaMat = new THREE.MeshStandardMaterial({ color: 0x2a4a30, roughness: 0.9 });
    const arena = new THREE.Mesh(arenaGeo, arenaMat);
    arena.rotation.x = -Math.PI / 2;
    arena.position.y = 0.01;
    arena.receiveShadow = true;
    this.scene.add(arena);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3a3a4a, roughness: 0.85, metalness: 0.05 });
    const stoneGeo = new THREE.BoxGeometry(2, 0.1, 2);
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.position.set(Math.cos(angle) * 20, 0.05, Math.sin(angle) * 20);
      stone.rotation.y = angle;
      stone.receiveShadow = true;
      this.scene.add(stone);
    }

    const gridHelper = new THREE.GridHelper(60, 30, 0x1a2a1a, 0x1a2a1a);
    gridHelper.position.y = 0.02;
    this.scene.add(gridHelper);
  }

  private addDungeonElements() {
    const pillarPositions = [
      { x: 25, z: 0 }, { x: -25, z: 0 },
      { x: 0, z: 25 }, { x: 0, z: -25 },
      { x: 18, z: 18 }, { x: -18, z: 18 },
      { x: 18, z: -18 }, { x: -18, z: -18 },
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

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x333344, roughness: 0.9, metalness: 0.04 });
    const wallSegments = [
      { x: 35, z: 35, ry: Math.PI / 4 },
      { x: -35, z: 35, ry: -Math.PI / 4 },
      { x: 35, z: -35, ry: -Math.PI / 4 + Math.PI },
      { x: -35, z: -35, ry: Math.PI / 4 + Math.PI },
    ];
    wallSegments.forEach(w => {
      for (let i = 0; i < 3; i++) {
        const h = 5 - i * 1.5;
        const wallGeo = new THREE.BoxGeometry(8, h, 0.8);
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.set(w.x + i * 0.3, h / 2, w.z);
        wall.rotation.y = w.ry;
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.scene.add(wall);
      }
    });
  }

  private addTrees() {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.95 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1a4d2e, roughness: 0.9 });

    for (let i = 0; i < 60; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 40 + Math.random() * 100;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const h = 8 + Math.random() * 12;

      const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, h, 6);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(x, h / 2, z);
      trunk.castShadow = true;
      this.scene.add(trunk);

      for (let j = 0; j < 3; j++) {
        const fr = (3 - j) * 2.5;
        const folGeo = new THREE.ConeGeometry(fr, 4, 7);
        const foliage = new THREE.Mesh(folGeo, foliageMat);
        foliage.position.set(x, h - 2 + j * 2.5, z);
        foliage.castShadow = true;
        this.scene.add(foliage);
      }
    }
  }

  private addRocks() {
    for (let i = 0; i < 30; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 25 + Math.random() * 80;
      const scale = 0.5 + Math.random() * 2;
      const rockGeo = new THREE.DodecahedronGeometry(scale, 0);
      const rock = new THREE.Mesh(rockGeo, this.sharedRockMat);
      rock.position.set(Math.cos(angle) * r, scale * 0.4, Math.sin(angle) * r);
      rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }
  }

  private addTorches() {
    const torchPositions = [
      { x: 28, z: 0 }, { x: -28, z: 0 },
      { x: 0, z: 28 }, { x: 0, z: -28 },
      { x: 20, z: 20 }, { x: -20, z: 20 },
      { x: 20, z: -20 }, { x: -20, z: -20 },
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
  }
}
