import * as THREE from 'three';
import { Enemy } from './types';

export class EnemyManager {
  scene: THREE.Scene;
  enemies: Enemy[] = [];
  private spawnTimer: number = 2;
  private spawnInterval: number = 3;
  private maxEnemies: number = 12;
  private wave: number = 1;
  private enemiesKilled: number = 0;

  onEnemyKilled: ((exp: number) => void) | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  spawnWave(wave: number) {
    this.wave = wave;
    const count = Math.min(3 + wave * 2, this.maxEnemies);
    for (let i = 0; i < count; i++) {
      setTimeout(() => this.spawnEnemy(), i * 400);
    }
  }

  spawnEnemy() {
    if (this.enemies.filter(e => e.state !== 'dead').length >= this.maxEnemies) return;

    const angle = Math.random() * Math.PI * 2;
    const dist = 35 + Math.random() * 20;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    // Zombie/skeleton body
    const enemyType = Math.random() < 0.6 ? 'zombie' : 'skeleton';
    const colors = enemyType === 'zombie'
      ? { body: 0x2d5a1b, skin: 0x4a7c3f, bone: 0x666633 }
      : { body: 0x555566, skin: 0xccccaa, bone: 0xeeeecc };

    // Body
    const bodyGeo = new THREE.BoxGeometry(0.55, 0.8, 0.25);
    const bodyMesh = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: colors.body }));
    bodyMesh.position.y = 1.0;
    bodyMesh.castShadow = true;
    group.add(bodyMesh);

    // Head
    const headGeo = new THREE.BoxGeometry(0.38, 0.38, 0.32);
    const headMesh = new THREE.Mesh(headGeo, new THREE.MeshLambertMaterial({ color: colors.skin }));
    headMesh.position.y = 1.65;
    headMesh.castShadow = true;
    group.add(headMesh);

    // Eyes
    const eyeGeo = new THREE.BoxGeometry(0.08, 0.06, 0.33);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.1, 1.68, 0);
    group.add(leftEye);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.1, 1.68, 0);
    group.add(rightEye);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.16, 0.55, 0.16);
    const armMat = new THREE.MeshLambertMaterial({ color: colors.skin });
    const leftArm = new THREE.Mesh(armGeo, armMat);
    leftArm.position.set(-0.38, 0.95, 0);
    leftArm.userData.isArm = true;
    group.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, armMat);
    rightArm.position.set(0.38, 0.95, 0);
    rightArm.userData.isArm = true;
    group.add(rightArm);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.2, 0.5, 0.2);
    const legMat = new THREE.MeshLambertMaterial({ color: colors.body });
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.16, 0.35, 0);
    leftLeg.userData.isLeg = true;
    leftLeg.userData.isLeft = true;
    group.add(leftLeg);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.16, 0.35, 0);
    rightLeg.userData.isLeg = true;
    group.add(rightLeg);

    // Enemy weapon (club / blade)
    const wepGeo = new THREE.BoxGeometry(0.08, 0.6, 0.08);
    const wepMat = new THREE.MeshLambertMaterial({ color: 0x7b3f00 });
    const wep = new THREE.Mesh(wepGeo, wepMat);
    wep.position.set(0.45, 0.72, 0.1);
    group.add(wep);

    // Health bar (above head)
    const hbarBgGeo = new THREE.PlaneGeometry(0.8, 0.08);
    const hbarBgMat = new THREE.MeshBasicMaterial({ color: 0x333333, side: THREE.DoubleSide });
    const hbarBg = new THREE.Mesh(hbarBgGeo, hbarBgMat);
    hbarBg.position.y = 2.2;
    hbarBg.userData.isHpBg = true;
    group.add(hbarBg);

    const hbarGeo = new THREE.PlaneGeometry(0.78, 0.06);
    const hbarMat = new THREE.MeshBasicMaterial({ color: 0xff2244, side: THREE.DoubleSide });
    const hbar = new THREE.Mesh(hbarGeo, hbarMat);
    hbar.position.set(0, 2.2, 0.01);
    hbar.userData.isHpBar = true;
    group.add(hbar);

    this.scene.add(group);

    const health = 50 + this.wave * 20;
    const enemy: Enemy = {
      mesh: group,
      health,
      maxHealth: health,
      speed: 3 + this.wave * 0.5 + Math.random() * 1.5,
      damage: 8 + this.wave * 3,
      state: 'idle',
      attackCooldown: 1.2,
      attackTimer: 0,
      distanceToPlayer: 999,
    };

    this.enemies.push(enemy);
  }

  update(dt: number, playerPos: THREE.Vector3, wave: number) {
    this.wave = wave;

    // Spawn timer
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = this.spawnInterval;
      if (this.enemies.filter(e => e.state !== 'dead').length < this.maxEnemies) {
        this.spawnEnemy();
      }
    }

    const time = Date.now() * 0.001;

    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;

      const pos = enemy.mesh.position;
      const toPlayer = playerPos.clone().sub(pos);
      toPlayer.y = 0;
      enemy.distanceToPlayer = toPlayer.length();

      // State machine
      if (enemy.distanceToPlayer < 30) {
        enemy.state = 'chase';
      } else {
        enemy.state = 'idle';
      }

      if (enemy.distanceToPlayer < 2.2) {
        enemy.state = 'attack';
      }

      // Movement
      if (enemy.state === 'chase') {
        const dir = toPlayer.normalize();
        pos.x += dir.x * enemy.speed * dt;
        pos.z += dir.z * enemy.speed * dt;
        enemy.mesh.lookAt(playerPos.clone().setY(0));
      }

      // Attack
      if (enemy.state === 'attack') {
        enemy.attackTimer -= dt;
        if (enemy.attackTimer <= 0) {
          enemy.attackTimer = enemy.attackCooldown;
        }
      }

      // Walk/attack animation
      const walkPhase = time * enemy.speed * 1.5;
      enemy.mesh.traverse(child => {
        if (child.userData.isLeg) {
          const sign = child.userData.isLeft ? 1 : -1;
          child.rotation.x = enemy.state === 'chase' ? Math.sin(walkPhase * sign) * 0.5 : 0;
        }
        if (child.userData.isArm) {
          if (enemy.state === 'attack') {
            child.rotation.x = Math.sin(time * 6) * 0.6 - 1;
          } else {
            child.rotation.x = Math.sin(walkPhase) * 0.3;
          }
        }
      });

      // Make health bars face camera
      enemy.mesh.traverse(child => {
        if (child.userData.isHpBg || child.userData.isHpBar) {
          child.lookAt(playerPos.clone().setY(child.getWorldPosition(new THREE.Vector3()).y));
        }
        // Update HP bar width
        if (child.userData.isHpBar) {
          const ratio = enemy.health / enemy.maxHealth;
          child.scale.x = ratio;
          (child as THREE.Mesh).position.x = (ratio - 1) * 0.39;
        }
      });
    }

    // Remove dead enemies
    this.enemies = this.enemies.filter(e => {
      if (e.state === 'dead' && e.mesh.userData.deathTimer <= 0) {
        this.scene.remove(e.mesh);
        return false;
      }
      return true;
    });
  }

  checkPlayerAttack(playerPos: THREE.Vector3, playerFwd: THREE.Vector3, range: number, damage: number, isAoe: boolean = false): number {
    let hits = 0;
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      const toEnemy = enemy.mesh.position.clone().sub(playerPos);
      toEnemy.y = 0;
      const dist = toEnemy.length();

      let inRange = false;
      if (isAoe) {
        inRange = dist < range + 3;
      } else {
        const dot = toEnemy.normalize().dot(playerFwd);
        inRange = dist < range && dot > 0.3;
      }

      if (inRange) {
        enemy.health -= damage;
        hits++;
        this.createHitFlash(enemy);
        if (enemy.health <= 0) {
          this.killEnemy(enemy);
        }
      }
    }
    return hits;
  }

  private createHitFlash(enemy: Enemy) {
    const originalColors: Map<THREE.Mesh, THREE.Color> = new Map();
    enemy.mesh.traverse(child => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshLambertMaterial) {
        originalColors.set(child, (child.material as THREE.MeshLambertMaterial).color.clone());
        (child.material as THREE.MeshLambertMaterial).color.set(0xffffff);
      }
    });
    setTimeout(() => {
      enemy.mesh.traverse(child => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshLambertMaterial) {
          const orig = originalColors.get(child);
          if (orig) (child.material as THREE.MeshLambertMaterial).color.copy(orig);
        }
      });
    }, 100);
  }

  private killEnemy(enemy: Enemy) {
    enemy.state = 'dead';
    enemy.mesh.userData.deathTimer = 0.5;
    this.enemiesKilled++;

    // Death animation: fall
    const duration = 500;
    const start = Date.now();
    const startRot = enemy.mesh.rotation.z;
    const interval = setInterval(() => {
      const t = (Date.now() - start) / duration;
      enemy.mesh.rotation.z = startRot + t * Math.PI / 2;
      enemy.mesh.position.y = Math.max(-0.5, -t * 1.5);
      enemy.mesh.userData.deathTimer = (1 - t) * 0.5;
      if (t >= 1) {
        clearInterval(interval);
        enemy.mesh.userData.deathTimer = 0;
      }
    }, 16);

    // Notify for XP
    const exp = 20 + this.wave * 10;
    this.onEnemyKilled?.(exp);
  }

  getEnemyCount(): number {
    return this.enemies.filter(e => e.state !== 'dead').length;
  }

  checkEnemyAttack(playerPos: THREE.Vector3): number {
    let totalDamage = 0;
    for (const enemy of this.enemies) {
      if (enemy.state === 'attack' && enemy.attackTimer <= 0.05) {
        totalDamage += enemy.damage;
      }
    }
    return totalDamage;
  }

  dispose() {
    for (const enemy of this.enemies) {
      this.scene.remove(enemy.mesh);
    }
    this.enemies = [];
  }
}
