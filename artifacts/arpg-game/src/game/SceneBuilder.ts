import * as THREE from 'three';

export class SceneBuilder {
  scene: THREE.Scene;
  
  constructor(scene: THREE.Scene) {
    this.scene = scene;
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
    const ambient = new THREE.AmbientLight(0x1a1a2e, 0.4);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffa95c, 0.8);
    sun.position.set(50, 80, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 0.1;
    sun.shadow.camera.far = 500;
    sun.shadow.camera.left = -100;
    sun.shadow.camera.right = 100;
    sun.shadow.camera.top = 100;
    sun.shadow.camera.bottom = -100;
    this.scene.add(sun);

    const backLight = new THREE.DirectionalLight(0x3344aa, 0.3);
    backLight.position.set(-30, 40, -50);
    this.scene.add(backLight);
  }

  private addFog() {
    this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.008);
    this.scene.background = new THREE.Color(0x0a0a1a);
  }

  private addSkyDome() {
    const skyGeo = new THREE.SphereGeometry(400, 32, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      color: 0x0a0a2e,
      side: THREE.BackSide,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);

    // Stars
    const starCount = 1000;
    const starGeo = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const r = 380;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.5 });
    const stars = new THREE.Points(starGeo, starMat);
    this.scene.add(stars);
  }

  private addGround() {
    const groundGeo = new THREE.PlaneGeometry(400, 400, 80, 80);
    
    // Terrain displacement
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
    
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x1a3320 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Arena floor (flat center)
    const arenaGeo = new THREE.CircleGeometry(30, 64);
    const arenaMat = new THREE.MeshLambertMaterial({ color: 0x2a4a30 });
    const arena = new THREE.Mesh(arenaGeo, arenaMat);
    arena.rotation.x = -Math.PI / 2;
    arena.position.y = 0.01;
    this.scene.add(arena);

    // Stone path pattern
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const r = 20;
      const stoneGeo = new THREE.BoxGeometry(2, 0.1, 2);
      const stoneMat = new THREE.MeshLambertMaterial({ color: 0x3a3a4a });
      const stone = new THREE.Mesh(stoneGeo, stoneMat);
      stone.position.set(Math.cos(angle) * r, 0.05, Math.sin(angle) * r);
      stone.rotation.y = angle;
      this.scene.add(stone);
    }

    // Grid lines for arena
    const gridHelper = new THREE.GridHelper(60, 30, 0x223322, 0x223322);
    gridHelper.position.y = 0.02;
    this.scene.add(gridHelper);
  }

  private addDungeonElements() {
    // Ruined walls / pillars around arena
    const pillarPositions = [
      { x: 25, z: 0 }, { x: -25, z: 0 },
      { x: 0, z: 25 }, { x: 0, z: -25 },
      { x: 18, z: 18 }, { x: -18, z: 18 },
      { x: 18, z: -18 }, { x: -18, z: -18 },
    ];

    pillarPositions.forEach(pos => {
      const pillarGeo = new THREE.CylinderGeometry(0.7, 0.9, 8, 8);
      const pillarMat = new THREE.MeshLambertMaterial({ color: 0x444455 });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(pos.x, 4, pos.z);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      // Pillar cap
      const capGeo = new THREE.BoxGeometry(1.6, 0.5, 1.6);
      const cap = new THREE.Mesh(capGeo, pillarMat);
      cap.position.set(pos.x, 8.25, pos.z);
      this.scene.add(cap);

      // Edge lines on pillar
      const edges = new THREE.EdgesGeometry(pillarGeo);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x666677 });
      const outline = new THREE.LineSegments(edges, edgeMat);
      outline.position.copy(pillar.position);
      this.scene.add(outline);
    });

    // Ruin walls at corners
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
        const wallMat = new THREE.MeshLambertMaterial({ color: 0x333344 });
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.set(w.x + i * 0.3, h / 2, w.z);
        wall.rotation.y = w.ry;
        wall.castShadow = true;
        this.scene.add(wall);
      }
    });
  }

  private addTrees() {
    const positions = [];
    for (let i = 0; i < 60; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 40 + Math.random() * 100;
      positions.push({ x: Math.cos(angle) * r, z: Math.sin(angle) * r });
    }

    positions.forEach(pos => {
      const h = 8 + Math.random() * 12;
      const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, h, 6);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3d2b1f });
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(pos.x, h / 2, pos.z);
      trunk.castShadow = true;
      this.scene.add(trunk);

      // Foliage layers
      for (let i = 0; i < 3; i++) {
        const r = (3 - i) * 2.5;
        const folGeo = new THREE.ConeGeometry(r, 4, 7);
        const folMat = new THREE.MeshLambertMaterial({ color: 0x1a4d2e });
        const foliage = new THREE.Mesh(folGeo, folMat);
        foliage.position.set(pos.x, h - 2 + i * 2.5, pos.z);
        foliage.castShadow = true;
        this.scene.add(foliage);
      }
    });
  }

  private addRocks() {
    for (let i = 0; i < 30; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 25 + Math.random() * 80;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;

      const scale = 0.5 + Math.random() * 2;
      const rockGeo = new THREE.DodecahedronGeometry(scale, 0);
      const rockMat = new THREE.MeshLambertMaterial({ color: 0x555566 });
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(x, scale * 0.4, z);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.castShadow = true;
      this.scene.add(rock);

      const edges = new THREE.EdgesGeometry(rockGeo);
      const outline = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x888899 }));
      outline.position.copy(rock.position);
      outline.rotation.copy(rock.rotation);
      this.scene.add(outline);
    }
  }

  private addTorches() {
    const torchPositions = [
      { x: 28, z: 0 }, { x: -28, z: 0 },
      { x: 0, z: 28 }, { x: 0, z: -28 },
      { x: 20, z: 20 }, { x: -20, z: 20 },
      { x: 20, z: -20 }, { x: -20, z: -20 },
    ];

    torchPositions.forEach(pos => {
      // Torch pole
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.5, 6);
      const poleMat = new THREE.MeshLambertMaterial({ color: 0x3d2b1f });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(pos.x, 1.25, pos.z);
      this.scene.add(pole);

      // Torch head
      const headGeo = new THREE.CylinderGeometry(0.12, 0.08, 0.3, 6);
      const headMat = new THREE.MeshLambertMaterial({ color: 0x555544 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(pos.x, 2.65, pos.z);
      this.scene.add(head);

      // Flame light
      const light = new THREE.PointLight(0xff6620, 2, 12, 2);
      light.position.set(pos.x, 3, pos.z);
      this.scene.add(light);

      // Flame mesh
      const flameGeo = new THREE.ConeGeometry(0.12, 0.4, 6);
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8822 });
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(pos.x, 3, pos.z);
      flame.userData.isFlame = true;
      flame.userData.baseY = 3;
      this.scene.add(flame);
    });
  }

  animateFlames(time: number) {
    this.scene.traverse((obj) => {
      if (obj.userData.isFlame) {
        obj.position.y = obj.userData.baseY + Math.sin(time * 8 + obj.position.x) * 0.05;
        obj.scale.y = 0.8 + Math.sin(time * 10 + obj.position.z) * 0.2;
      }
    });
  }
}
