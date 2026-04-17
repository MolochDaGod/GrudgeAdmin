import * as THREE from 'three';
import { CameraMode, PlayerStats, WeaponStats } from './types';
import { WEAPONS, KEYBINDS } from './constants';

export class PlayerController {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;

  // Movement
  velocity: THREE.Vector3 = new THREE.Vector3();
  position: THREE.Vector3 = new THREE.Vector3(0, 1.8, 0);
  yaw: number = 0;
  pitch: number = 0;
  moveSpeed: number = 8;
  isGrounded: boolean = true;
  jumpVelocity: number = 0;
  isRolling: boolean = false;
  rollTimer: number = 0;
  rollDir: THREE.Vector3 = new THREE.Vector3();

  // Input
  keys: Record<string, boolean> = {};
  mouseButtons: Record<number, boolean> = {};
  mouseDelta: { x: number; y: number } = { x: 0, y: 0 };
  mouseLocked: boolean = false;

  // Combat
  isAttacking: boolean = false;
  attackTimer: number = 0;
  isBlocking: boolean = false;
  isParrying: boolean = false;
  parryTimer: number = 0;
  comboStep: number = 0;
  comboTimer: number = 0;
  berserkerActive: boolean = false;
  berserkerTimer: number = 0;
  gunFirePending: boolean = false;
  gunRecoilTimer: number = 0;

  // Weapons
  equippedWeapons: [WeaponStats, WeaponStats] = [WEAPONS[0], WEAPONS[2]];
  activeWeaponIndex: 0 | 1 = 0;
  weaponSwapCooldown: number = 0;

  // Camera
  cameraMode: CameraMode = 'arpg';
  cameraModes: CameraMode[] = ['first-person', 'third-person', 'arpg'];
  cameraModeIndex: number = 2;

  // Third person/ARPG camera orbit
  cameraAngleH: number = 0;
  cameraAngleV: number = 0.3;
  cameraDistance: number = 6;
  cameraTarget: THREE.Vector3 = new THREE.Vector3();

  // Player visuals (third person)
  playerGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
  weaponMesh: THREE.Mesh | null = null;
  secondWeaponMesh: THREE.Mesh | null = null;

  // First person weapon
  fpWeaponGroup: THREE.Group;
  fpCamera: THREE.PerspectiveCamera;

  // Animation
  walkCycle: number = 0;
  attackAnimTimer: number = 0;
  bobTimer: number = 0;

  stats: PlayerStats;
  onStatChange: (() => void) | null = null;
  onAbilityUse: ((id: string) => void) | null = null;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, stats: PlayerStats) {
    this.scene = scene;
    this.camera = camera;
    this.stats = stats;

    this.playerGroup = new THREE.Group();
    this.scene.add(this.playerGroup);

    // Build retro survivor character
    this.bodyMesh = this.createBody();
    this.headMesh = this.createHead();
    this.leftArmGroup = this.createArm(true);
    this.rightArmGroup = this.createArm(false);
    this.leftLegGroup = this.createLeg(true);
    this.rightLegGroup = this.createLeg(false);

    this.playerGroup.add(this.bodyMesh);
    this.playerGroup.add(this.headMesh);
    this.playerGroup.add(this.leftArmGroup);
    this.playerGroup.add(this.rightArmGroup);
    this.playerGroup.add(this.leftLegGroup);
    this.playerGroup.add(this.rightLegGroup);
    this.playerGroup.position.copy(this.position);

    // First person arm / weapon
    this.fpCamera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.01, 1000);
    this.fpWeaponGroup = new THREE.Group();
    this.fpCamera.add(this.fpWeaponGroup);
    scene.add(this.fpCamera);

    this.buildWeaponMesh();
    this.setupInput();
  }

  private createBody(): THREE.Mesh {
    const geo = new THREE.BoxGeometry(0.6, 0.9, 0.28);
    const mat = new THREE.MeshLambertMaterial({ color: 0x2e4a1e });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 1.05;
    mesh.castShadow = true;

    // Add armor detail
    const armorGeo = new THREE.BoxGeometry(0.65, 0.5, 0.3);
    const armorMat = new THREE.MeshLambertMaterial({ color: 0x4a5568 });
    const armor = new THREE.Mesh(armorGeo, armorMat);
    armor.position.y = 0.15;
    mesh.add(armor);

    // Belt
    const beltGeo = new THREE.BoxGeometry(0.65, 0.08, 0.31);
    const beltMat = new THREE.MeshLambertMaterial({ color: 0x7b3f00 });
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.position.y = -0.15;
    mesh.add(belt);

    return mesh;
  }

  private createHead(): THREE.Mesh {
    const geo = new THREE.BoxGeometry(0.4, 0.4, 0.35);
    const mat = new THREE.MeshLambertMaterial({ color: 0xc68642 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 1.7;
    mesh.castShadow = true;

    // Helmet
    const helmetGeo = new THREE.BoxGeometry(0.44, 0.22, 0.38);
    const helmetMat = new THREE.MeshLambertMaterial({ color: 0x4a5568 });
    const helmet = new THREE.Mesh(helmetGeo, helmetMat);
    helmet.position.y = 0.12;
    mesh.add(helmet);

    // Visor
    const visorGeo = new THREE.BoxGeometry(0.3, 0.07, 0.39);
    const visorMat = new THREE.MeshLambertMaterial({ color: 0xff9900 });
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.02, 0.02);
    mesh.add(visor);

    return mesh;
  }

  private createArm(isLeft: boolean): THREE.Group {
    const group = new THREE.Group();
    const side = isLeft ? -1 : 1;

    // Upper arm
    const upperGeo = new THREE.BoxGeometry(0.18, 0.45, 0.18);
    const upperMat = new THREE.MeshLambertMaterial({ color: 0x2e4a1e });
    const upper = new THREE.Mesh(upperGeo, upperMat);
    upper.position.y = -0.22;
    upper.castShadow = true;

    // Forearm
    const foreGeo = new THREE.BoxGeometry(0.15, 0.4, 0.15);
    const foreMat = new THREE.MeshLambertMaterial({ color: 0xc68642 });
    const fore = new THREE.Mesh(foreGeo, foreMat);
    fore.position.y = -0.6;

    // Gauntlet
    const gaunGeo = new THREE.BoxGeometry(0.17, 0.2, 0.17);
    const gaunMat = new THREE.MeshLambertMaterial({ color: 0x4a5568 });
    const gaunt = new THREE.Mesh(gaunGeo, gaunMat);
    gaunt.position.y = -0.75;

    group.add(upper);
    group.add(fore);
    group.add(gaunt);
    group.position.set(side * 0.42, 1.35, 0);
    group.userData.isArm = true;
    group.userData.isLeft = isLeft;
    group.userData.baseRotX = isLeft ? 0 : 0;
    return group;
  }

  private createLeg(isLeft: boolean): THREE.Group {
    const group = new THREE.Group();
    const side = isLeft ? -1 : 1;

    // Thigh
    const thighGeo = new THREE.BoxGeometry(0.22, 0.45, 0.22);
    const thighMat = new THREE.MeshLambertMaterial({ color: 0x1a3a0f });
    const thigh = new THREE.Mesh(thighGeo, thighMat);
    thigh.position.y = -0.22;

    // Shin
    const shinGeo = new THREE.BoxGeometry(0.18, 0.4, 0.18);
    const shinMat = new THREE.MeshLambertMaterial({ color: 0x1a3a0f });
    const shin = new THREE.Mesh(shinGeo, shinMat);
    shin.position.y = -0.6;

    // Boot
    const bootGeo = new THREE.BoxGeometry(0.2, 0.15, 0.28);
    const bootMat = new THREE.MeshLambertMaterial({ color: 0x3d2b1f });
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.8, 0.05);

    // Greave
    const greaveGeo = new THREE.BoxGeometry(0.2, 0.25, 0.2);
    const greaveMat = new THREE.MeshLambertMaterial({ color: 0x4a5568 });
    const greave = new THREE.Mesh(greaveGeo, greaveMat);
    greave.position.y = -0.55;

    group.add(thigh);
    group.add(shin);
    group.add(boot);
    group.add(greave);
    group.position.set(side * 0.17, 0.62, 0);
    group.userData.isLeg = true;
    group.userData.isLeft = isLeft;
    return group;
  }

  buildWeaponMesh() {
    // Remove old weapon meshes
    if (this.weaponMesh) {
      this.rightArmGroup.remove(this.weaponMesh);
      this.weaponMesh = null;
    }

    // Remove FP weapon
    while (this.fpWeaponGroup.children.length > 0) {
      this.fpWeaponGroup.remove(this.fpWeaponGroup.children[0]);
    }

    const weapon = this.equippedWeapons[this.activeWeaponIndex];
    const secondWeapon = this.equippedWeapons[this.activeWeaponIndex === 0 ? 1 : 0];

    // 3rd person weapon
    this.weaponMesh = this.buildWeaponModel(weapon, false);
    this.weaponMesh.position.set(0.05, -0.9, 0.12);
    this.weaponMesh.rotation.set(Math.PI / 2, 0, 0);
    this.rightArmGroup.add(this.weaponMesh);

    // FP weapon
    const fpWeapon = this.buildWeaponModel(weapon, true);
    fpWeapon.position.set(0.3, -0.25, -0.5);
    this.fpWeaponGroup.add(fpWeapon);

    // FP arm
    const armGeo = new THREE.BoxGeometry(0.12, 0.35, 0.12);
    const armMat = new THREE.MeshLambertMaterial({ color: 0x2e4a1e });
    const fpArm = new THREE.Mesh(armGeo, armMat);
    fpArm.position.set(0.22, -0.35, -0.4);
    this.fpWeaponGroup.add(fpArm);

    const foreGeo = new THREE.BoxGeometry(0.1, 0.3, 0.1);
    const foreMat = new THREE.MeshLambertMaterial({ color: 0xc68642 });
    const fpFore = new THREE.Mesh(foreGeo, foreMat);
    fpFore.position.set(0.22, -0.52, -0.38);
    this.fpWeaponGroup.add(fpFore);
  }

  private buildWeaponModel(weapon: WeaponStats, fp: boolean): THREE.Mesh {
    const scale = fp ? 1.2 : 1;
    let geo: THREE.BufferGeometry;

    switch (weapon.type) {
      case 'sword': {
        geo = new THREE.BoxGeometry(0.06 * scale, 0.9 * scale, 0.06 * scale);
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: weapon.color }));
        // Guard
        const guardGeo = new THREE.BoxGeometry(0.3 * scale, 0.06 * scale, 0.08 * scale);
        const guard = new THREE.Mesh(guardGeo, new THREE.MeshLambertMaterial({ color: 0x7b3f00 }));
        guard.position.y = -0.35 * scale;
        mesh.add(guard);
        return mesh;
      }
      case 'axe': {
        geo = new THREE.BoxGeometry(0.07 * scale, 0.8 * scale, 0.07 * scale);
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x7b3f00 }));
        // Axe head
        const headGeo = new THREE.BoxGeometry(0.35 * scale, 0.3 * scale, 0.05 * scale);
        const head = new THREE.Mesh(headGeo, new THREE.MeshLambertMaterial({ color: weapon.color }));
        head.position.y = 0.35 * scale;
        mesh.add(head);
        return mesh;
      }
      case 'dagger': {
        geo = new THREE.BoxGeometry(0.05 * scale, 0.5 * scale, 0.04 * scale);
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: weapon.color }));
        // Guard
        const gGeo = new THREE.BoxGeometry(0.2 * scale, 0.05 * scale, 0.07 * scale);
        const guard = new THREE.Mesh(gGeo, new THREE.MeshLambertMaterial({ color: 0x333333 }));
        guard.position.y = -0.2 * scale;
        mesh.add(guard);
        return mesh;
      }
      case 'mace': {
        geo = new THREE.BoxGeometry(0.07 * scale, 0.7 * scale, 0.07 * scale);
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x7b3f00 }));
        // Head
        const headGeo = new THREE.SphereGeometry(0.15 * scale, 8, 8);
        const head = new THREE.Mesh(headGeo, new THREE.MeshLambertMaterial({ color: weapon.color }));
        head.position.y = 0.4 * scale;
        mesh.add(head);
        return mesh;
      }
      case 'gun': {
        // Body/frame
        const group = new THREE.Group() as any;
        const frameGeo = new THREE.BoxGeometry(0.1 * scale, 0.2 * scale, 0.45 * scale);
        const frameMat = new THREE.MeshLambertMaterial({ color: weapon.color });
        const frame = new THREE.Mesh(frameGeo, frameMat);
        // Barrel
        const barrelGeo = new THREE.BoxGeometry(0.06 * scale, 0.06 * scale, 0.5 * scale);
        const barrelMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
        const barrel = new THREE.Mesh(barrelGeo, barrelMat);
        barrel.position.set(0, 0.09 * scale, -0.2 * scale);
        // Grip/handle
        const gripGeo = new THREE.BoxGeometry(0.09 * scale, 0.22 * scale, 0.12 * scale);
        const gripMat = new THREE.MeshLambertMaterial({ color: 0x4a3728 });
        const grip = new THREE.Mesh(gripGeo, gripMat);
        grip.position.set(0, -0.19 * scale, 0.1 * scale);
        // Trigger guard
        const tgGeo = new THREE.BoxGeometry(0.04 * scale, 0.06 * scale, 0.16 * scale);
        const tgMat = new THREE.MeshLambertMaterial({ color: weapon.color });
        const tg = new THREE.Mesh(tgGeo, tgMat);
        tg.position.set(0, -0.1 * scale, 0.02 * scale);

        const mesh = new THREE.Mesh(frameGeo, frameMat);
        mesh.add(barrel);
        mesh.add(grip);
        mesh.add(tg);
        return mesh;
      }
      default:
        geo = new THREE.BoxGeometry(0.06 * scale, 0.9 * scale, 0.06 * scale);
        return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: weapon.color }));
    }
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.cameraModeIndex = this.cameraModes.indexOf(mode);
    this.playerGroup.visible = mode !== 'first-person';
    this.fpWeaponGroup.visible = mode === 'first-person';
    this.buildWeaponMesh();
  }

  setupInput() {
    document.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;

      if (e.code === KEYBINDS.CAMERA_CYCLE && !e.repeat) {
        this.cycleCameraMode();
      }
      // F1/F2/F3 direct camera mode selection
      if (e.code === 'F1' && !e.repeat) { e.preventDefault(); this.setCameraMode('first-person'); }
      if (e.code === 'F2' && !e.repeat) { e.preventDefault(); this.setCameraMode('third-person'); }
      if (e.code === 'F3' && !e.repeat) { e.preventDefault(); this.setCameraMode('arpg'); }

      if (e.code === KEYBINDS.SWAP_WEAPON && !e.repeat) {
        this.swapWeapon();
      }
      if (e.code === KEYBINDS.JUMP && this.isGrounded) {
        this.jump();
      }
      if (e.code === KEYBINDS.ROLL && !e.repeat && !this.isRolling) {
        this.startRoll();
      }
    });

    document.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    document.addEventListener('mousedown', (e) => {
      this.mouseButtons[e.button] = true;
      if (e.button === 0 && this.mouseLocked) this.startAttack();
      if (e.button === 2 && this.mouseLocked) this.startBlock();
    });

    document.addEventListener('mouseup', (e) => {
      this.mouseButtons[e.button] = false;
      if (e.button === 2) this.stopBlock();
    });

    document.addEventListener('mousemove', (e) => {
      if (this.mouseLocked) {
        this.mouseDelta.x += e.movementX;
        this.mouseDelta.y += e.movementY;
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.mouseLocked = document.pointerLockElement !== null;
    });

    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  cycleCameraMode() {
    this.cameraModeIndex = (this.cameraModeIndex + 1) % this.cameraModes.length;
    this.cameraMode = this.cameraModes[this.cameraModeIndex];
    this.playerGroup.visible = this.cameraMode !== 'first-person';
    this.fpWeaponGroup.visible = this.cameraMode === 'first-person';
    this.fpCamera.position.copy(this.position).add(new THREE.Vector3(0, 0.1, 0));
    this.buildWeaponMesh();
  }

  swapWeapon() {
    if (this.weaponSwapCooldown > 0) return;
    this.activeWeaponIndex = this.activeWeaponIndex === 0 ? 1 : 0;
    this.weaponSwapCooldown = 0.5;
    this.buildWeaponMesh();
  }

  jump() {
    if (!this.isGrounded) return;
    this.jumpVelocity = 8;
    this.isGrounded = false;
  }

  startRoll() {
    if (this.stats.stamina < 20) return;
    this.isRolling = true;
    this.rollTimer = 0.4;
    const forward = this.getForwardDir();
    const right = this.getRightDir();
    const dx = (this.keys[KEYBINDS.MOVE_RIGHT] ? 1 : 0) - (this.keys[KEYBINDS.MOVE_LEFT] ? 1 : 0);
    const dz = (this.keys[KEYBINDS.MOVE_FORWARD] ? -1 : 0) + (this.keys[KEYBINDS.MOVE_BACKWARD] ? 1 : 0);
    this.rollDir.copy(forward.multiplyScalar(-dz)).add(right.multiplyScalar(dx));
    if (this.rollDir.lengthSq() < 0.01) this.rollDir.copy(this.getForwardDir().negate());
    this.rollDir.normalize();
    this.stats.stamina = Math.max(0, this.stats.stamina - 20);
    this.onStatChange?.();
  }

  startAttack() {
    if (this.isAttacking) return;
    const weapon = this.equippedWeapons[this.activeWeaponIndex];
    if (weapon.type === 'gun') {
      // Guns fire immediately with recoil animation
      const fireCooldown = 0.6 / weapon.speed;
      this.isAttacking = true;
      this.attackTimer = fireCooldown;
      this.attackAnimTimer = fireCooldown;
      this.gunFirePending = true;
      this.gunRecoilTimer = 0.12;
      return;
    }
    const attackDuration = 0.5 / weapon.speed * (this.berserkerActive ? 0.5 : 1);
    this.isAttacking = true;
    this.attackTimer = attackDuration;
    this.attackAnimTimer = attackDuration;
    this.comboTimer = attackDuration + 0.3;
    this.comboStep = (this.comboStep + 1) % 3;
  }

  startBlock() {
    this.isBlocking = true;
    this.isParrying = true;
    this.parryTimer = 0.25; // Parry window
  }

  stopBlock() {
    this.isBlocking = false;
    setTimeout(() => { this.isParrying = false; }, 250);
  }

  getForwardDir(): THREE.Vector3 {
    const dir = new THREE.Vector3(
      -Math.sin(this.yaw),
      0,
      -Math.cos(this.yaw)
    );
    return dir.normalize();
  }

  getRightDir(): THREE.Vector3 {
    return new THREE.Vector3(
      -Math.sin(this.yaw - Math.PI / 2),
      0,
      -Math.cos(this.yaw - Math.PI / 2)
    ).normalize();
  }

  update(dt: number) {
    this.handleMouse(dt);
    this.handleMovement(dt);
    this.handleGravity(dt);
    this.handleTimers(dt);
    this.updatePlayerBody(dt);
    this.updateCamera();
    this.regenStats(dt);
  }

  private handleMouse(dt: number) {
    const sensitivity = 0.002;
    this.yaw -= this.mouseDelta.x * sensitivity;
    
    if (this.cameraMode === 'first-person') {
      this.pitch -= this.mouseDelta.y * sensitivity;
      this.pitch = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, this.pitch));
    } else {
      // Orbit camera
      this.cameraAngleH -= this.mouseDelta.x * sensitivity;
      this.cameraAngleV -= this.mouseDelta.y * sensitivity;
      this.cameraAngleV = Math.max(0.05, Math.min(Math.PI / 2.2, this.cameraAngleV));
    }

    this.mouseDelta.x = 0;
    this.mouseDelta.y = 0;
  }

  private handleMovement(dt: number) {
    const speed = this.moveSpeed * (this.berserkerActive ? 1.3 : 1) * (this.isBlocking ? 0.5 : 1);
    const forward = this.getForwardDir();
    const right = this.getRightDir();

    let moving = false;
    const moveVec = new THREE.Vector3();

    if (this.isRolling) {
      moveVec.copy(this.rollDir).multiplyScalar(speed * 1.8);
      moving = true;
    } else {
      if (this.keys[KEYBINDS.MOVE_FORWARD]) { moveVec.add(forward); moving = true; }
      if (this.keys[KEYBINDS.MOVE_BACKWARD]) { moveVec.sub(forward); moving = true; }
      if (this.keys[KEYBINDS.MOVE_LEFT]) { moveVec.sub(right); moving = true; }
      if (this.keys[KEYBINDS.MOVE_RIGHT]) { moveVec.add(right); moving = true; }
      if (moveVec.lengthSq() > 0) moveVec.normalize().multiplyScalar(speed);
    }

    this.position.x += moveVec.x * dt;
    this.position.z += moveVec.z * dt;

    // Clamp to arena
    const maxR = 180;
    const dist = Math.sqrt(this.position.x ** 2 + this.position.z ** 2);
    if (dist > maxR) {
      this.position.x = (this.position.x / dist) * maxR;
      this.position.z = (this.position.z / dist) * maxR;
    }

    // Walk bob
    if (moving && this.isGrounded) {
      this.walkCycle += dt * 8 * (this.berserkerActive ? 1.5 : 1);
      this.bobTimer += dt * 8;
    }

    if (moving) {
      this.stats.stamina = Math.max(0, this.stats.stamina - dt * 5);
    }
  }

  private handleGravity(dt: number) {
    const groundY = 0;
    if (!this.isGrounded) {
      this.jumpVelocity -= 20 * dt;
      this.position.y += this.jumpVelocity * dt;
    }
    if (this.position.y <= 1.8) {
      this.position.y = 1.8;
      this.jumpVelocity = 0;
      this.isGrounded = true;
    }
  }

  private handleTimers(dt: number) {
    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.isAttacking = false;
        this.attackTimer = 0;
      }
    }
    if (this.comboTimer > 0) this.comboTimer -= dt;
    else this.comboStep = 0;

    if (this.parryTimer > 0) this.parryTimer -= dt;
    else this.isParrying = false;

    if (this.rollTimer > 0) {
      this.rollTimer -= dt;
      if (this.rollTimer <= 0) this.isRolling = false;
    }

    if (this.weaponSwapCooldown > 0) this.weaponSwapCooldown -= dt;

    if (this.berserkerActive) {
      this.berserkerTimer -= dt;
      if (this.berserkerTimer <= 0) this.berserkerActive = false;
    }
    if (this.gunRecoilTimer > 0) this.gunRecoilTimer -= dt;
  }

  private updatePlayerBody(dt: number) {
    this.playerGroup.position.copy(this.position);
    this.playerGroup.position.y = 0;
    this.playerGroup.rotation.y = this.yaw;

    // Walk animation
    const walkPhase = this.walkCycle;
    const isMoving = this.keys[KEYBINDS.MOVE_FORWARD] || this.keys[KEYBINDS.MOVE_BACKWARD] ||
      this.keys[KEYBINDS.MOVE_LEFT] || this.keys[KEYBINDS.MOVE_RIGHT];

    if (isMoving && this.isGrounded) {
      this.leftLegGroup.rotation.x = Math.sin(walkPhase) * 0.5;
      this.rightLegGroup.rotation.x = -Math.sin(walkPhase) * 0.5;
      this.leftArmGroup.rotation.x = -Math.sin(walkPhase) * 0.4;
      this.rightArmGroup.rotation.x = Math.sin(walkPhase) * 0.4;
      this.bodyMesh.rotation.z = Math.sin(walkPhase) * 0.03;
    } else {
      this.leftLegGroup.rotation.x *= 0.8;
      this.rightLegGroup.rotation.x *= 0.8;
      if (!this.isAttacking) {
        this.leftArmGroup.rotation.x *= 0.8;
        this.rightArmGroup.rotation.x *= 0.8;
      }
    }

    // Attack animation
    if (this.isAttacking && this.attackAnimTimer > 0) {
      const weaponType = this.equippedWeapons[this.activeWeaponIndex].type;
      if (weaponType === 'gun') {
        // Gun recoil: snap arm back then return
        const recoilT = this.gunRecoilTimer > 0 ? (this.gunRecoilTimer / 0.12) : 0;
        this.rightArmGroup.rotation.x = -recoilT * 0.8;
        this.rightArmGroup.position.z = recoilT * 0.08;
      } else {
        const t = 1 - (this.attackTimer / this.attackAnimTimer);
        const swing = Math.sin(t * Math.PI);
        if (weaponType === 'dagger') {
          this.rightArmGroup.rotation.x = -swing * 1.5;
          this.leftArmGroup.rotation.x = -swing * 1.2;
        } else {
          const comboDir = this.comboStep % 2 === 0 ? 1 : -1;
          this.rightArmGroup.rotation.x = -swing * 1.8;
          this.rightArmGroup.rotation.z = -swing * comboDir * 0.5;
        }
      }
    } else {
      this.rightArmGroup.position.z = 0;
    }

    // Block animation
    if (this.isBlocking) {
      this.leftArmGroup.rotation.x = -1.2;
      this.leftArmGroup.rotation.z = 0.4;
    } else if (!this.isAttacking) {
      this.leftArmGroup.rotation.z *= 0.8;
    }

    // Jump
    if (!this.isGrounded) {
      this.leftLegGroup.rotation.x = -0.4;
      this.rightLegGroup.rotation.x = -0.4;
    }

    // Berserker glow effect
    if (this.berserkerActive) {
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.01);
      this.bodyMesh.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          (obj.material as THREE.MeshLambertMaterial).emissive = new THREE.Color(0.3 * pulse, 0, 0);
        }
      });
    }

    // Roll animation
    if (this.isRolling) {
      this.playerGroup.rotation.x = Math.sin(this.rollTimer * Math.PI / 0.4) * 0.6;
    } else {
      this.playerGroup.rotation.x = 0;
    }
  }

  updateCamera() {
    switch (this.cameraMode) {
      case 'first-person':
        this.fpCamera.position.copy(this.position).add(new THREE.Vector3(0, 0.1, 0));
        this.fpCamera.rotation.set(0, 0, 0);
        this.fpCamera.rotation.order = 'YXZ';
        this.fpCamera.rotation.y = this.yaw;
        this.fpCamera.rotation.x = this.pitch;

        // Bob
        const bobAmount = this.isGrounded ? Math.sin(this.bobTimer) * 0.03 : 0;
        this.fpCamera.position.y += bobAmount;

        // Ensure fpWeaponGroup is visible
        this.fpWeaponGroup.visible = true;
        this.playerGroup.visible = false;

        // Copy FP camera orientation to main camera (for rendering)
        this.camera.position.copy(this.fpCamera.position);
        this.camera.rotation.copy(this.fpCamera.rotation);
        this.camera.quaternion.copy(this.fpCamera.quaternion);
        break;

      case 'third-person': {
        const tpDist = 5;
        const tpHeight = 2;
        const camX = this.position.x + Math.sin(this.yaw + this.cameraAngleH) * tpDist;
        const camZ = this.position.z + Math.cos(this.yaw + this.cameraAngleH) * tpDist;
        const camY = this.position.y + tpHeight + Math.sin(this.cameraAngleV) * tpDist * 0.5;
        this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.1);
        this.cameraTarget.copy(this.position).add(new THREE.Vector3(0, 1.2, 0));
        this.camera.lookAt(this.cameraTarget);
        this.playerGroup.visible = true;
        this.fpWeaponGroup.visible = false;
        break;
      }

      case 'arpg': {
        // Over-the-shoulder ARPG camera
        const dist = this.cameraDistance;
        const h = this.cameraAngleH + this.yaw;
        const v = this.cameraAngleV;
        const camX = this.position.x + Math.sin(h) * dist * Math.cos(v);
        const camZ = this.position.z + Math.cos(h) * dist * Math.cos(v);
        const camY = this.position.y + dist * Math.sin(v) + 0.5;
        this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.08);
        this.cameraTarget.lerp(
          this.position.clone().add(new THREE.Vector3(0, 1.4, 0)),
          0.1
        );
        this.camera.lookAt(this.cameraTarget);
        this.playerGroup.visible = true;
        this.fpWeaponGroup.visible = false;
        break;
      }
    }
  }

  private regenStats(dt: number) {
    // Stamina regen
    if (!this.keys[KEYBINDS.MOVE_FORWARD] && !this.keys[KEYBINDS.MOVE_BACKWARD] &&
      !this.keys[KEYBINDS.MOVE_LEFT] && !this.keys[KEYBINDS.MOVE_RIGHT]) {
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + dt * 15);
    }

    // Mana regen
    this.stats.mana = Math.min(this.stats.maxMana, this.stats.mana + dt * 3);
  }

  takeDamage(amount: number) {
    if (this.isBlocking) amount *= this.isParrying ? 0 : 0.3;
    this.stats.health = Math.max(0, this.stats.health - amount);
    this.onStatChange?.();
  }

  activateBerserker() {
    this.berserkerActive = true;
    this.berserkerTimer = 5;
  }

  getAttackDamage(): number {
    const weapon = this.equippedWeapons[this.activeWeaponIndex];
    const baseStr = this.stats.strength;
    const damage = weapon.damage + baseStr * 0.5;
    return damage * (this.berserkerActive ? 1.5 : 1);
  }

  getAttackRange(): number {
    return this.equippedWeapons[this.activeWeaponIndex].range;
  }

  gainExperience(amount: number) {
    this.stats.experience += amount;
    const needed = this.stats.level * 100;
    if (this.stats.experience >= needed) {
      this.stats.experience -= needed;
      this.stats.level++;
      this.stats.skillPoints += 2;
      this.stats.maxHealth += 10;
      this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 10);
      this.stats.maxMana += 5;
    }
    this.onStatChange?.();
  }

  dispose() {
    document.removeEventListener('keydown', () => { });
    document.removeEventListener('keyup', () => { });
    document.removeEventListener('mousedown', () => { });
    document.removeEventListener('mouseup', () => { });
    document.removeEventListener('mousemove', () => { });
  }
}
