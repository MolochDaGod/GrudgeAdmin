import * as THREE from 'three';
import { Enemy } from './types';
import { AssetManager, ENEMY_DEFS } from './AssetManager';
import { sampleTerrainHeight } from './TerrainBuilder';
import { groundY as groundFloor } from './GroundSampler';

const ENEMY_TYPE_KEYS = ENEMY_DEFS.map(d => d.key);

export class EnemyManager {
  scene: THREE.Scene;
  enemies: Enemy[] = [];
  private assetManager: AssetManager | null = null;
  private spawnTimer: number = 2;
  private spawnInterval: number = 3;
  private maxEnemies: number = 12;
  private wave: number = 1;
  private enemiesKilled: number = 0;

  private mixers: Map<Enemy, THREE.AnimationMixer> = new Map();

  onEnemyKilled: ((exp: number) => void) | null = null;
  onEnemyKilledAt: ((exp: number, position: THREE.Vector3, tier: 'basic' | 'elite' | 'boss') => void) | null = null;

  private sharedHpBgGeo: THREE.PlaneGeometry;
  private sharedHpBgMat: THREE.MeshBasicMaterial;
  private sharedHpMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, assetManager?: AssetManager) {
    this.scene = scene;
    this.assetManager = assetManager ?? null;

    this.sharedHpBgGeo = new THREE.PlaneGeometry(0.8, 0.08);
    this.sharedHpBgMat = new THREE.MeshBasicMaterial({ color: 0x333333, side: THREE.DoubleSide });
    this.sharedHpMat = new THREE.MeshBasicMaterial({ color: 0xff2244, side: THREE.DoubleSide, depthTest: false });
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

    // Spawn closer (was 35-55) so enemies enter chase state immediately
    // and start animating, instead of standing motionless until the player
    // walks within 30 m.
    const angle = Math.random() * Math.PI * 2;
    const dist = 18 + Math.random() * 14;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    const enemyTypeKey = ENEMY_TYPE_KEYS[Math.floor(Math.random() * ENEMY_TYPE_KEYS.length)];
    const group = new THREE.Group();
    group.position.set(x, groundFloor(x, z), z);

    const loaded = this.assetManager?.cloneEnemyTemplate(enemyTypeKey);

    if (loaded) {
      const { group: modelGroup, mixer, animations, footOffsetY } = loaded;

      // Plant feet at y=0 in the wrapper group's local frame. Without
      // the bbox-derived offset the FBX hip origin lands at the terrain
      // and the model is buried up to the waist.
      modelGroup.position.y = footOffsetY;
      group.add(modelGroup);

      if (mixer && animations.length > 0) {
        // FBX/GLB clips can be named anything ("Walk", "walk",
        // "Armature|Walk", "mixamo.com|Walk", "Run", "Idle"...). Fall back
        // through every plausible name, then to the first clip in the file.
        const findClip = (...names: string[]) => {
          for (const n of names) {
            const c = THREE.AnimationClip.findByName(animations, n);
            if (c) return c;
            const fuzzy = animations.find(a => a.name.toLowerCase().includes(n.toLowerCase()));
            if (fuzzy) return fuzzy;
          }
          return null;
        };
        const clip = findClip('Walk', 'walk', 'Run', 'run', 'Idle', 'idle')
          || animations[0];
        if (clip) {
          const action = mixer.clipAction(clip);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.play();
        }
      }

      group.userData.enemyTypeKey = enemyTypeKey;
      group.userData.modelGroup = modelGroup;
      group.userData.mixer = mixer;
      group.userData.animations = animations;
      group.userData.hasRealModel = true;
    } else {
      this.buildProceduralEnemy(group, enemyTypeKey);
      group.userData.hasRealModel = false;
    }

    this.addHealthBar(group);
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

    if (loaded?.mixer) {
      this.mixers.set(enemy, loaded.mixer);
    }

    this.enemies.push(enemy);
  }

  private buildProceduralEnemy(group: THREE.Group, typeKey: string) {
    const def = ENEMY_DEFS.find(d => d.key === typeKey);
    const bodyColor = def?.color ?? 0x2d5a1b;

    const bodyGeo = new THREE.BoxGeometry(0.55, 0.8, 0.25);
    const bodyMesh = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.8, metalness: 0.1 }));
    bodyMesh.position.y = 1.0;
    bodyMesh.castShadow = true;
    group.add(bodyMesh);

    const headGeo = new THREE.BoxGeometry(0.38, 0.38, 0.32);
    const headMesh = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color: 0xc8a882, roughness: 0.9 }));
    headMesh.position.y = 1.65;
    headMesh.castShadow = true;
    group.add(headMesh);

    const eyeGeo = new THREE.BoxGeometry(0.08, 0.06, 0.33);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    [-0.1, 0.1].forEach(ox => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ox, 1.68, 0);
      group.add(eye);
    });

    const armGeo = new THREE.BoxGeometry(0.16, 0.55, 0.16);
    const armMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.8 });
    [-0.38, 0.38].forEach((ox, i) => {
      const arm = new THREE.Mesh(armGeo, armMat);
      arm.position.set(ox, 0.95, 0);
      arm.userData.isArm = true;
      arm.userData.isLeft = i === 0;
      group.add(arm);
    });

    const legGeo = new THREE.BoxGeometry(0.2, 0.5, 0.2);
    const legMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.8 });
    [-0.16, 0.16].forEach((ox, i) => {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(ox, 0.35, 0);
      leg.userData.isLeg = true;
      leg.userData.isLeft = i === 0;
      group.add(leg);
    });
  }

  private addHealthBar(group: THREE.Group) {
    const hbarBg = new THREE.Mesh(this.sharedHpBgGeo, this.sharedHpBgMat);
    hbarBg.position.y = 2.6;
    hbarBg.userData.isHpBg = true;
    group.add(hbarBg);

    const hbarGeo = new THREE.PlaneGeometry(0.78, 0.06);
    const hbarMat = this.sharedHpMat.clone();
    const hbar = new THREE.Mesh(hbarGeo, hbarMat);
    hbar.position.set(0, 2.6, 0.01);
    hbar.userData.isHpBar = true;
    group.add(hbar);
  }

  update(dt: number, playerPos: THREE.Vector3, wave: number) {
    this.wave = wave;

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

      const mixer = this.mixers.get(enemy);
      if (mixer) mixer.update(dt);

      const pos = enemy.mesh.position;
      const toPlayer = playerPos.clone().sub(pos);
      toPlayer.y = 0;
      enemy.distanceToPlayer = toPlayer.length();

      if (enemy.distanceToPlayer < 30) {
        enemy.state = 'chase';
      } else {
        enemy.state = 'idle';
      }

      if (enemy.distanceToPlayer < 2.2) {
        enemy.state = 'attack';
      }

      if (enemy.state === 'chase') {
        const dir = toPlayer.normalize();
        pos.x += dir.x * enemy.speed * dt;
        pos.z += dir.z * enemy.speed * dt;
        enemy.mesh.lookAt(new THREE.Vector3(playerPos.x, pos.y, playerPos.z));
      }

      // Apply knockback velocity (decays exponentially) on top of chase
      // movement, so a heavy hit visibly punches the enemy back even while
      // they're trying to close in.
      if (enemy.knockback && enemy.knockback.lengthSq() > 0.0001) {
        pos.x += enemy.knockback.x * dt;
        pos.z += enemy.knockback.z * dt;
        enemy.knockback.multiplyScalar(Math.exp(-5 * dt));
      }

      // Always re-anchor enemies to the terrain heightmap so they don't
      // sink into hills or float over valleys when they wander out of the
      // flat arena. (Death animation overrides this — see _deathSinkY.)
      if (enemy.mesh.userData.deathTimer == null) {
        // BVH raycast against the actual terrain mesh — same source the
        // player uses, so units never visually drift relative to each
        // other on slopes or chunk seams.
        pos.y = groundFloor(pos.x, pos.z);
      }

      if (enemy.state === 'attack') {
        enemy.attackTimer -= dt;
        if (enemy.attackTimer <= 0) {
          enemy.attackTimer = enemy.attackCooldown;
        }
      }

      if (!enemy.mesh.userData.hasRealModel) {
        this.animateProceduralEnemy(enemy, time);
      }

      enemy.mesh.traverse(child => {
        if (child.userData.isHpBg || child.userData.isHpBar) {
          child.lookAt(new THREE.Vector3(playerPos.x, child.getWorldPosition(new THREE.Vector3()).y, playerPos.z));
        }
        if (child.userData.isHpBar) {
          const ratio = enemy.health / enemy.maxHealth;
          child.scale.x = Math.max(0, ratio);
          (child as THREE.Mesh).position.x = (ratio - 1) * 0.39;
        }
      });
    }

    this.enemies = this.enemies.filter(e => {
      if (e.state === 'dead' && e.mesh.userData.deathTimer <= 0) {
        this.mixers.delete(e);
        this.scene.remove(e.mesh);
        return false;
      }
      return true;
    });
  }

  private animateProceduralEnemy(enemy: Enemy, time: number) {
    const walkPhase = time * enemy.speed * 1.5;
    // Subtle idle sway so enemies never look frozen, even before they enter
    // chase range.
    const idleSway = Math.sin(time * 1.2) * 0.05;
    enemy.mesh.traverse(child => {
      if (child.userData.isLeg) {
        const sign = child.userData.isLeft ? 1 : -1;
        child.rotation.x = enemy.state === 'chase'
          ? Math.sin(walkPhase * sign) * 0.5
          : Math.sin(time * 1.2 + sign) * 0.06;
      }
      if (child.userData.isArm) {
        child.rotation.x = enemy.state === 'attack'
          ? Math.sin(time * 6) * 0.6 - 1
          : (enemy.state === 'chase' ? Math.sin(walkPhase) * 0.3 : idleSway);
      }
    });
  }

  checkPlayerAttack(
    playerPos: THREE.Vector3,
    playerFwd: THREE.Vector3,
    range: number,
    damage: number,
    isAoe: boolean = false,
    knockbackForce: number = 0,
    arcDot: number = 0.3,
  ): number {
    let hits = 0;
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue;
      const toEnemy = enemy.mesh.position.clone().sub(playerPos);
      toEnemy.y = 0;
      const dist = toEnemy.length();

      let inRange = false;
      const dir = toEnemy.clone().normalize();
      if (isAoe) {
        inRange = dist < range + 3;
      } else {
        inRange = dist < range && dir.dot(playerFwd) > arcDot;
      }

      if (inRange) {
        enemy.health -= damage;
        hits++;
        this.createHitFlash(enemy);
        if (knockbackForce > 0) {
          if (!enemy.knockback) enemy.knockback = new THREE.Vector3();
          enemy.knockback.add(dir.multiplyScalar(knockbackForce));
        }
        this.onEnemyDamaged?.(enemy.mesh.position, damage);
        if (enemy.health <= 0) this.killEnemy(enemy);
      }
    }
    return hits;
  }

  /** Fires whenever any damage is dealt — used by GameEngine for VFX/audio. */
  onEnemyDamaged: ((position: THREE.Vector3, amount: number) => void) | null = null;

  private createHitFlash(enemy: Enemy) {
    const origMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    enemy.mesh.traverse(child => {
      if (child instanceof THREE.Mesh && !child.userData.isHpBg && !child.userData.isHpBar) {
        origMats.set(child, child.material);
        const flash = Array.isArray(child.material)
          ? child.material.map(() => new THREE.MeshBasicMaterial({ color: 0xffffff }))
          : new THREE.MeshBasicMaterial({ color: 0xffffff });
        child.material = flash as any;
      }
    });
    setTimeout(() => {
      enemy.mesh.traverse(child => {
        if (child instanceof THREE.Mesh) {
          const orig = origMats.get(child);
          if (orig !== undefined) child.material = orig as any;
        }
      });
    }, 80);
  }

  killEnemy(enemy: Enemy) {
    enemy.state = 'dead';
    enemy.mesh.userData.deathTimer = 0.5;
    this.enemiesKilled++;

    const duration = 500;
    const start = Date.now();
    const startRotZ = enemy.mesh.rotation.z;
    const iv = setInterval(() => {
      const t = Math.min((Date.now() - start) / duration, 1);
      enemy.mesh.rotation.z = startRotZ + t * Math.PI / 2;
      enemy.mesh.position.y = -t * 1.5;
      enemy.mesh.userData.deathTimer = (1 - t) * 0.5;
      if (t >= 1) {
        clearInterval(iv);
        enemy.mesh.userData.deathTimer = 0;
      }
    }, 16);

    const exp = 20 + this.wave * 10;
    this.onEnemyKilled?.(exp);

    // determine tier by wave
    const tier: 'basic' | 'elite' | 'boss' =
      this.wave >= 8 ? 'boss' : this.wave >= 4 ? 'elite' : 'basic';
    const dropPos = enemy.mesh.position.clone();
    dropPos.y = 0;
    this.onEnemyKilledAt?.(exp, dropPos, tier);
  }

  getEnemyCount(): number {
    return this.enemies.filter(e => e.state !== 'dead').length;
  }

  checkEnemyAttack(playerPos: THREE.Vector3): number {
    let total = 0;
    for (const enemy of this.enemies) {
      if (enemy.state === 'attack' && enemy.attackTimer <= 0.05) {
        total += enemy.damage;
      }
    }
    return total;
  }

  dispose() {
    for (const enemy of this.enemies) {
      this.scene.remove(enemy.mesh);
    }
    this.mixers.clear();
    this.enemies = [];
    this.sharedHpBgGeo.dispose();
    this.sharedHpBgMat.dispose();
    this.sharedHpMat.dispose();
  }
}
