import * as THREE from 'three';
import { SceneBuilder } from './SceneBuilder';
import { PlayerController } from './PlayerController';
import { EnemyManager } from './EnemyManager';
import { AbilitySystem } from './AbilitySystem';
import { PlayerStats, GameState, Projectile } from './types';
import { INITIAL_PLAYER_STATS, KEYBINDS, ABILITIES } from './constants';

interface Bullet {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  damage: number;
  lifetime: number;
  isShotgun: boolean;
  trailMeshes: THREE.Mesh[];
}

export class GameEngine {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;

  sceneBuilder: SceneBuilder;
  player: PlayerController;
  enemyManager: EnemyManager;
  abilitySystem: AbilitySystem;

  playerStats: PlayerStats;
  gameState: GameState;

  animFrameId: number = 0;
  lastTime: number = 0;
  wave: number = 1;
  waveTimer: number = 0;
  waveCooldown: number = 15;
  bullets: Bullet[] = [];

  onStatsUpdate: ((stats: PlayerStats) => void) | null = null;
  onGameStateUpdate: ((state: GameState) => void) | null = null;
  onAbilityCooldown: ((id: string, remaining: number) => void) | null = null;
  onCameraModeChange: ((mode: string) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.playerStats = { ...INITIAL_PLAYER_STATS };
    this.gameState = {
      paused: false,
      mainMenuOpen: true,
      skillTreeOpen: false,
      inventoryOpen: false,
      killCount: 0,
      score: 0,
      wave: 1,
      gameStarted: false,
    };

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    // Scene
    this.scene = new THREE.Scene();

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.05,
      1000
    );

    // Build scene environment
    this.sceneBuilder = new SceneBuilder(this.scene);
    this.sceneBuilder.buildEnvironment();

    // Player
    this.player = new PlayerController(this.scene, this.camera, this.playerStats);
    this.player.onStatChange = () => this.onStatsUpdate?.(this.playerStats);
    this.player.onAbilityUse = (id) => {
      // handled in abilities
    };

    // Enemies
    this.enemyManager = new EnemyManager(this.scene);
    this.enemyManager.onEnemyKilled = (exp) => {
      this.gameState.killCount++;
      this.gameState.score += 100 + this.wave * 25;
      this.player.gainExperience(exp);
      this.onGameStateUpdate?.(this.gameState);
    };

    // Abilities
    this.abilitySystem = new AbilitySystem(this.scene);
    this.abilitySystem.onAbilityUsed = (id, remaining) => {
      this.onAbilityCooldown?.(id, remaining);
    };

    // Resize
    window.addEventListener('resize', this.onResize);

    // Key for abilities
    document.addEventListener('keydown', this.handleAbilityKey);

    // Key for pause/menu
    document.addEventListener('keydown', this.handleMenuKey);
  }

  handleAbilityKey = (e: KeyboardEvent) => {
    if (!this.gameState.gameStarted || this.gameState.paused) return;
    const abilityKeys: Record<string, string> = {
      'Digit1': 'whirlwind',
      'Digit2': 'fireball',
      'Digit3': 'shield_bash',
      'Digit4': 'berserker_rage',
      'Digit5': 'lightning_strike',
    };
    const abilityId = abilityKeys[e.code];
    if (!abilityId) return;

    const fwd = this.player.getForwardDir().negate();

    this.abilitySystem.use(
      abilityId,
      this.player.position,
      fwd,
      this.playerStats.mana,
      (damage, isAoe) => {
        this.enemyManager.checkPlayerAttack(
          this.player.position,
          fwd,
          10,
          damage,
          isAoe
        );
      },
      (mana) => {
        this.playerStats.mana = Math.max(0, this.playerStats.mana - mana);
        this.onStatsUpdate?.(this.playerStats);
      },
      () => {
        this.player.activateBerserker();
      }
    );
  };

  handleMenuKey = (e: KeyboardEvent) => {
    if (e.code === KEYBINDS.PAUSE) {
      if (!this.gameState.gameStarted) return;
      if (this.gameState.skillTreeOpen) {
        this.gameState.skillTreeOpen = false;
        this.onGameStateUpdate?.(this.gameState);
        return;
      }
      this.gameState.paused = !this.gameState.paused;
      this.onGameStateUpdate?.(this.gameState);
      if (this.gameState.paused) {
        document.exitPointerLock();
      } else {
        const canvas = this.renderer.domElement;
        canvas.requestPointerLock();
      }
    }
    if (e.code === KEYBINDS.SKILL_TREE && this.gameState.gameStarted) {
      this.gameState.skillTreeOpen = !this.gameState.skillTreeOpen;
      this.gameState.paused = this.gameState.skillTreeOpen;
      this.onGameStateUpdate?.(this.gameState);
      if (this.gameState.paused) document.exitPointerLock();
    }
  };

  startGame() {
    this.gameState.mainMenuOpen = false;
    this.gameState.gameStarted = true;
    this.gameState.paused = false;
    this.onGameStateUpdate?.(this.gameState);
    this.startGameplay();
  }

  // Called by React directly — only starts gameplay mechanics, no state mutation
  startGameplay() {
    this.enemyManager.spawnWave(1);
    try {
      const lockResult = this.renderer.domElement.requestPointerLock();
      if (lockResult instanceof Promise) lockResult.catch(() => {});
    } catch (_) {}
  }

  fireBullet(spread: number = 0) {
    const weapon = this.player.equippedWeapons[this.player.activeWeaponIndex];
    const isShotgun = weapon.id === 'hellfire_shotgun';
    const dir = this.player.getForwardDir().negate();
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();
    }

    // Bullet mesh
    const bulletColor = isShotgun ? 0xff6600 : 0xffff44;
    const bulletGeo = new THREE.SphereGeometry(0.06, 6, 6);
    const bulletMat = new THREE.MeshBasicMaterial({ color: bulletColor });
    const bulletMesh = new THREE.Mesh(bulletGeo, bulletMat);
    bulletMesh.position.copy(this.player.position).add(new THREE.Vector3(0, 0.1, 0));
    bulletMesh.position.add(dir.clone().multiplyScalar(0.8));
    this.scene.add(bulletMesh);

    // Muzzle flash
    const flashGeo = new THREE.SphereGeometry(0.15, 6, 6);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.copy(bulletMesh.position);
    this.scene.add(flash);
    setTimeout(() => this.scene.remove(flash), 60);

    const speed = isShotgun ? 28 : 45;
    const bullet: Bullet = {
      mesh: bulletMesh,
      velocity: dir.clone().multiplyScalar(speed),
      damage: weapon.damage,
      lifetime: weapon.range / speed,
      isShotgun,
      trailMeshes: [],
    };
    this.bullets.push(bullet);
  }

  updateBullets(dt: number) {
    const weapon = this.player.equippedWeapons[this.player.activeWeaponIndex];
    const activeEnemies = this.enemyManager.enemies.filter(e => e.state !== 'dead');

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.lifetime -= dt;

      if (b.lifetime <= 0) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      b.mesh.position.addScaledVector(b.velocity, dt);

      // Trail particles
      if (Math.random() < 0.6) {
        const trailGeo = new THREE.SphereGeometry(0.03, 4, 4);
        const trailMat = new THREE.MeshBasicMaterial({
          color: b.isShotgun ? 0xff3300 : 0xffee66,
          transparent: true, opacity: 0.5,
        });
        const trail = new THREE.Mesh(trailGeo, trailMat);
        trail.position.copy(b.mesh.position);
        this.scene.add(trail);
        b.trailMeshes.push(trail);
        setTimeout(() => this.scene.remove(trail), 80);
      }

      // Hit detection
      for (let j = activeEnemies.length - 1; j >= 0; j--) {
        const enemy = activeEnemies[j];
        const dist = b.mesh.position.distanceTo(enemy.mesh.position);
        if (dist < 1.2) {
          enemy.health -= b.damage;
          if (enemy.health <= 0) {
            (this.enemyManager as any).killEnemy(enemy);
          }
          this.scene.remove(b.mesh);
          this.bullets.splice(i, 1);
          // Impact flash
          const impactGeo = new THREE.SphereGeometry(0.3, 6, 6);
          const impactMat = new THREE.MeshBasicMaterial({ color: b.isShotgun ? 0xff4400 : 0xffffff, transparent: true, opacity: 0.8 });
          const impact = new THREE.Mesh(impactGeo, impactMat);
          impact.position.copy(b.mesh.position);
          this.scene.add(impact);
          setTimeout(() => this.scene.remove(impact), 80);
          break;
        }
      }
    }
  }

  onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  loop = (time: number) => {
    this.animFrameId = requestAnimationFrame(this.loop);
    const dt = Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;

    if (!this.gameState.paused && this.gameState.gameStarted) {
      this.update(dt);
    }

    this.render(time);
  };

  update(dt: number) {
    this.player.update(dt);
    this.abilitySystem.update(dt);
    this.sceneBuilder.animateFlames(Date.now() * 0.001);

    // Enemy AI
    this.enemyManager.update(dt, this.player.position, this.wave);

    const activeWeapon = this.player.equippedWeapons[this.player.activeWeaponIndex];
    const isGun = activeWeapon.type === 'gun';

    // Handle gun fire
    if (isGun && this.player.gunFirePending) {
      this.player.gunFirePending = false;
      const isShotgun = activeWeapon.id === 'hellfire_shotgun';
      if (isShotgun) {
        // Shotgun fires 6 pellets in a spread
        for (let i = 0; i < 6; i++) this.fireBullet(0.28);
      } else {
        this.fireBullet(0);
      }
    }

    // Update bullets
    this.updateBullets(dt);

    // Check melee player attack hits (only non-gun weapons)
    if (!isGun && this.player.isAttacking && this.player.attackTimer > this.player.attackAnimTimer * 0.6) {
      const fwd = this.player.getForwardDir().negate();
      this.enemyManager.checkPlayerAttack(
        this.player.position,
        fwd,
        this.player.getAttackRange(),
        this.player.getAttackDamage(),
        false
      );
    }

    // Check enemy attacks on player
    const enemyDamage = this.enemyManager.checkEnemyAttack(this.player.position);
    if (enemyDamage > 0) {
      this.player.takeDamage(enemyDamage);
      this.onStatsUpdate?.(this.playerStats);
    }

    // Check projectile hits on enemies
    const activeEnemies = this.enemyManager.enemies.filter(e => e.state !== 'dead');
    const enemyPositions = activeEnemies.map(e => e.mesh.position);
    this.abilitySystem.checkProjectileHits(enemyPositions, (index, damage) => {
      const enemy = activeEnemies[index];
      if (enemy) {
        enemy.health -= damage;
        if (enemy.health <= 0) {
          (this.enemyManager as any).killEnemy(enemy);
        }
      }
    });

    // Wave progression
    this.waveTimer += dt;
    if (this.waveTimer >= this.waveCooldown && this.enemyManager.getEnemyCount() < 4) {
      this.wave++;
      this.waveTimer = 0;
      this.gameState.wave = this.wave;
      this.enemyManager.spawnWave(this.wave);
      this.onGameStateUpdate?.(this.gameState);
    }

    // Camera mode notification
    this.onCameraModeChange?.(this.player.cameraMode);

    // Player death
    if (this.playerStats.health <= 0) {
      this.gameState.paused = true;
      this.onGameStateUpdate?.(this.gameState);
    }
  }

  render(time: number) {
    this.renderer.render(this.scene, this.camera);
  }

  start() {
    this.lastTime = performance.now();
    this.animFrameId = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('keydown', this.handleAbilityKey);
    document.removeEventListener('keydown', this.handleMenuKey);
    this.bullets.forEach(b => this.scene.remove(b.mesh));
    this.bullets = [];
    this.player.dispose();
    this.abilitySystem.dispose();
    this.enemyManager.dispose();
    this.renderer.dispose();
    try { document.exitPointerLock(); } catch (_) {}
  }
}
