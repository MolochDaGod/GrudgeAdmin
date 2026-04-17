import * as THREE from 'three';
import { SceneBuilder } from './SceneBuilder';
import { PlayerController } from './PlayerController';
import { EnemyManager } from './EnemyManager';
import { AbilitySystem } from './AbilitySystem';
import { PlayerStats, GameState } from './types';
import { INITIAL_PLAYER_STATS, KEYBINDS, ABILITIES } from './constants';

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

    // Request pointer lock
    this.renderer.domElement.requestPointerLock();

    // Spawn first wave
    this.enemyManager.spawnWave(1);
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

    // Check player attack hits
    if (this.player.isAttacking && this.player.attackTimer > this.player.attackAnimTimer * 0.6) {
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
    this.player.dispose();
    this.abilitySystem.dispose();
    this.enemyManager.dispose();
    this.renderer.dispose();
    document.exitPointerLock();
  }
}
