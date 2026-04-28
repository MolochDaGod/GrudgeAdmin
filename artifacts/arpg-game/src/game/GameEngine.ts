import * as THREE from 'three';
import { SceneBuilder } from './SceneBuilder';
import { PlayerController } from './PlayerController';
import { EnemyManager } from './EnemyManager';
import { AbilitySystem } from './AbilitySystem';
import { AssetManager } from './AssetManager';
import { installBVH, buildBVHsForScene } from './BVHRaycast';
import { setGroundScene } from './GroundSampler';
import { PerfMonitor } from './PerfMonitor';
import { PlayerStats, GameState } from './types';
import { INITIAL_PLAYER_STATS, KEYBINDS, ABILITIES } from './constants';
import { Inventory } from './Inventory';
import { LootManager } from './LootManager';
import { ItemDef } from './Items';
import { AudioManager } from './AudioManager';
import { DamageNumbers } from './DamageNumbers';
import { GamepadInput } from './GamepadInput';
import { DebugPanel } from './DebugPanel';
import { CombatFX } from './CombatFX';
import { CharacterConfig, DEFAULT_CHARACTER_CONFIG } from './CharacterConfig';
import { FogSystem } from './world/FogSystem';
import { RainSystem } from './world/RainSystem';
import { getFogOfWar } from './world/FogOfWar';
import { getResourceSystem } from './world/ResourceSystem';
import { getNPCManager } from './ai/NPCManager';
import { getSaveGameService } from './SaveGameService';

interface Bullet {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  damage: number;
  lifetime: number;
  isShotgun: boolean;
}

const _bulletGeoCache = new THREE.SphereGeometry(0.06, 5, 5);
const _flashGeoCache = new THREE.SphereGeometry(0.18, 5, 5);
const _impactGeoCache = new THREE.SphereGeometry(0.3, 5, 5);

export class GameEngine {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;

  assetManager: AssetManager;
  sceneBuilder!: SceneBuilder;
  player!: PlayerController;
  enemyManager!: EnemyManager;
  abilitySystem: AbilitySystem;
  perfMonitor!: PerfMonitor;
  inventory!: Inventory;
  lootManager!: LootManager;
  audio: AudioManager;
  combatFX: CombatFX = new CombatFX();
  damageNumbers!: DamageNumbers;
  gamepad!: GamepadInput;
  debugPanel!: DebugPanel;
  fogSystem!: FogSystem;
  rainSystem!: RainSystem;

  playerStats: PlayerStats;
  gameState: GameState;

  animFrameId: number = 0;
  lastTime: number = 0;
  wave: number = 1;
  waveTimer: number = 0;
  waveCooldown: number = 15;
  bullets: Bullet[] = [];
  assetsLoaded: boolean = false;

  onStatsUpdate: ((stats: PlayerStats) => void) | null = null;
  onGameStateUpdate: ((state: GameState) => void) | null = null;
  onAbilityCooldown: ((id: string, remaining: number) => void) | null = null;
  onCameraModeChange: ((mode: string) => void) | null = null;
  onLoadProgress: ((fraction: number) => void) | null = null;
  onAssetsLoaded: (() => void) | null = null;
  onInventoryUpdate: (() => void) | null = null;
  onItemPickup: ((def: ItemDef) => void) | null = null;

  characterConfig: CharacterConfig;

  constructor(canvas: HTMLCanvasElement, characterConfig: CharacterConfig = DEFAULT_CHARACTER_CONFIG) {
    this.characterConfig = characterConfig;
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

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap was deprecated in three r178+. PCF + shadow.radius
    // gives equivalent softness on most hardware without the deprecation warning.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Terrain streams in dynamically, so shadows must update every frame.
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    installBVH();
    this.perfMonitor = new PerfMonitor();
    this.audio = new AudioManager();
    this.gamepad = new GamepadInput(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0c14);
    // Register the scene with the central ground sampler so all systems
    // (player, enemies, props) BVH-raycast against the same world.
    setGroundScene(this.scene);
    // Fog aura — wraps the 100 m player bubble; also manages gloom atmosphere.
    this.fogSystem  = new FogSystem(this.scene);
    this.rainSystem = new RainSystem(this.scene);
    // Initialise the resource system for this scene (singleton).
    getResourceSystem(this.scene);
    // Initialise the NPC manager's player-position array.
    getNPCManager().playerPositions = [];
    // Far plane extended for open-world terrain (7×7 chunks, ~900 m radius).
    // Fog (density=0.0018) hides everything past ~600 m, so the extra range
    // only costs frustum-cull overhead, which is cheap.
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 1400);

    this.assetManager = new AssetManager(this.renderer);
    this.assetManager.buildEnvironment();
    this.scene.environment = this.assetManager.envMap;

    this.abilitySystem = new AbilitySystem(this.scene, this.camera);
    this.abilitySystem.onAbilityUsed = (id, remaining) => {
      this.onAbilityCooldown?.(id, remaining);
    };

    window.addEventListener('resize', this.onResize);
    document.addEventListener('keydown', this.handleAbilityKey);
    document.addEventListener('keydown', this.handleMenuKey);

    this.assetManager.loadAll((fraction) => {
      this.onLoadProgress?.(fraction);
    }, this.characterConfig).then(async () => {
      this.assetsLoaded = true;

      this.sceneBuilder = new SceneBuilder(this.scene, this.assetManager);
      // Awaiting ensures all 4 GLB world locations are in the scene before
      // gameplay starts. GLB progress is reported via assetManager.onProgress.
      await this.sceneBuilder.buildEnvironment();

      // Floating damage numbers + runtime debug GUI live alongside the scene.
      this.damageNumbers = new DamageNumbers(this.scene);
      this.debugPanel = new DebugPanel({
        scene: this.scene,
        camera: this.camera,
        renderer: this.renderer,
        forceShadowUpdate: () => { this.renderer.shadowMap.needsUpdate = true; },
        resetPlayer: () => { if (this.player) this.player.position.set(0, 0, 0); },
      });

      // BVH-accelerate every static collider for cheap raycasts (camera
      // occlusion, melee, click-to-move). Skinned/dynamic meshes are skipped.
      buildBVHsForScene(this.scene);

      // Force one shadow render now that lights + casters are in place,
      // then leave shadowMap.autoUpdate = false (set on the renderer above).
      this.renderer.shadowMap.needsUpdate = true;

      this.inventory = new Inventory();
      this.inventory.onPickup = (def) => this.onItemPickup?.(def);

      this.player = new PlayerController(this.scene, this.camera, this.playerStats, this.assetManager, this.inventory);

      // Feed the third-person camera the world's static colliders so it can
      // dolly inward when a wall, pillar, or hill blocks line-of-sight.
      const occluders: THREE.Object3D[] = [];
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.SkinnedMesh) return;
        if (obj instanceof THREE.Mesh && (obj.geometry as { boundsTree?: unknown }).boundsTree) {
          occluders.push(obj);
        } else if (obj instanceof THREE.InstancedMesh) {
          occluders.push(obj);
        }
      });
      this.player.tpCamera.setOccluders(occluders);
      this.player.onStatChange = () => this.onStatsUpdate?.(this.playerStats);

      // wire inventory change → notify UI (after player is set so applyEquipmentStats fires first)
      const playerOnInvChange = this.inventory.onChange;
      this.inventory.onChange = () => {
        playerOnInvChange?.();
        this.onInventoryUpdate?.();
      };

      this.lootManager = new LootManager(this.scene, this.inventory);

      this.enemyManager = new EnemyManager(this.scene, this.assetManager);
      this.enemyManager.onEnemyKilledAt = (exp, position, tier) => {
        this.gameState.killCount++;
        this.gameState.score += 100 + this.wave * 25;
        this.player.gainExperience(exp);
        this.lootManager.dropFromEnemy(position, tier);
        this.audio.play('kill');
        this.damageNumbers.spawn(position, exp, { color: 0x69f0ae });
        this.onGameStateUpdate?.(this.gameState);
      };
      // Hook every damage event for floating numbers + impact SFX.
      this.enemyManager.onEnemyDamaged = (pos, dmg) => {
        this.damageNumbers.spawn(pos, dmg);
        this.audio.play('hit');
      };
      this.enemyManager.onEnemyShotHit = (dmg) => {
        this.player.takeDamage(dmg);
        this.audio.play('damage');
        this.onStatsUpdate?.(this.playerStats);
        this.abilitySystem.flashNoiseSphere(
          this.player.position.clone().add(new THREE.Vector3(0, 1, 0)),
          'damage', 0.5,
        );
      };
      // Loot pickup audio.
      const prevPickup = this.onItemPickup;
      this.onItemPickup = (def) => {
        this.audio.play('pickup');
        prevPickup?.(def);
      };

      this.onAssetsLoaded?.();
    });
  }

  handleAbilityKey = (e: KeyboardEvent) => {
    if (!this.gameState.gameStarted || this.gameState.paused || !this.player) return;
    const abilityKeys: Record<string, string> = {
      'Digit1': 'whirlwind',
      'Digit2': 'fireball',
      'Digit3': 'shield_bash',
      'Digit4': 'berserker_rage',
      'Digit5': 'lightning_strike',
    };
    const abilityId = abilityKeys[e.code];
    if (!abilityId) return;

    const fwd = this.player.getForwardDir();

    this.audio.play('cast');

    this.abilitySystem.use(
      abilityId,
      this.player.position,
      fwd,
      this.playerStats.mana,
      (damage, isAoe) => {
        this.enemyManager.checkPlayerAttack(this.player.position, fwd, 10, damage, isAoe);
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
    if (!this.player) return;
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
        this.renderer.domElement.requestPointerLock();
      }
    }
    if (e.code === KEYBINDS.SKILL_TREE && this.gameState.gameStarted) {
      this.gameState.skillTreeOpen = !this.gameState.skillTreeOpen;
      this.gameState.paused = this.gameState.skillTreeOpen;
      this.onGameStateUpdate?.(this.gameState);
      if (this.gameState.paused) document.exitPointerLock();
    }
    if (e.code === KEYBINDS.INVENTORY && this.gameState.gameStarted) {
      this.gameState.inventoryOpen = !this.gameState.inventoryOpen;
      this.gameState.paused = this.gameState.inventoryOpen || this.gameState.skillTreeOpen;
      this.onGameStateUpdate?.(this.gameState);
      if (this.gameState.paused) document.exitPointerLock();
      else this.renderer.domElement.requestPointerLock();
    }
  };

  startGame() {
    this.gameState.mainMenuOpen = false;
    this.gameState.gameStarted = true;
    this.gameState.paused = false;
    this.onGameStateUpdate?.(this.gameState);
    this.startGameplay();

    // Begin cloud save auto-save loop
    getSaveGameService().startAutoSave(() => this._collectSaveData());
  }

  startGameplay() {
    if (!this.enemyManager) return;
    this.enemyManager.spawnWave(1);
    try {
      const lockResult = this.renderer.domElement.requestPointerLock();
      if (lockResult instanceof Promise) lockResult.catch(() => {});
    } catch (_) {}
  }

  fireBullet(spread: number = 0) {
    if (!this.player) return;
    const weapon = this.player.equippedWeapons[this.player.activeWeaponIndex];
    const isShotgun = weapon.id === 'hellfire_shotgun';
    const dir = this.player.getForwardDir();
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();
    }

    const bulletColor = isShotgun ? 0xff6600 : 0xffff44;
    const bulletMat = new THREE.MeshBasicMaterial({ color: bulletColor });
    const bulletMesh = new THREE.Mesh(_bulletGeoCache, bulletMat);
    bulletMesh.position.copy(this.player.position).add(new THREE.Vector3(0, 0.1, 0));
    bulletMesh.position.add(dir.clone().multiplyScalar(0.8));
    this.scene.add(bulletMesh);

    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    const flash = new THREE.Mesh(_flashGeoCache, flashMat);
    flash.position.copy(bulletMesh.position);
    this.scene.add(flash);
    setTimeout(() => { this.scene.remove(flash); flashMat.dispose(); }, 60);

    const speed = isShotgun ? 28 : 45;
    this.bullets.push({
      mesh: bulletMesh,
      velocity: dir.clone().multiplyScalar(speed),
      damage: weapon.damage,
      lifetime: weapon.range / speed,
      isShotgun,
    });
  }

  updateBullets(dt: number) {
    if (!this.enemyManager) return;
    const activeEnemies = this.enemyManager.enemies.filter(e => e.state !== 'dead');

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.lifetime -= dt;

      if (b.lifetime <= 0) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bullets.splice(i, 1);
        continue;
      }

      b.mesh.position.addScaledVector(b.velocity, dt);

      let hit = false;
      for (let j = activeEnemies.length - 1; j >= 0; j--) {
        const enemy = activeEnemies[j];
        const dist = b.mesh.position.distanceTo(enemy.mesh.position);
        if (dist < 1.5) {
          enemy.health -= b.damage;
          if (enemy.health <= 0) this.enemyManager.killEnemy(enemy);

          this.damageNumbers?.spawn(enemy.mesh.position, b.damage);
          this.audio.play('hit');

          this.scene.remove(b.mesh);
          (b.mesh.material as THREE.Material).dispose();
          this.bullets.splice(i, 1);

          const impactMat = new THREE.MeshBasicMaterial({ color: b.isShotgun ? 0xff4400 : 0xffffff, transparent: true, opacity: 0.8 });
          const impact = new THREE.Mesh(_impactGeoCache, impactMat);
          impact.position.copy(b.mesh.position);
          this.scene.add(impact);
          setTimeout(() => { this.scene.remove(impact); impactMat.dispose(); }, 80);

          hit = true;
          break;
        }
      }
      if (hit) continue;
    }
  }

  onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.player) {
      this.player.fpCamera.aspect = w / h;
      this.player.fpCamera.updateProjectionMatrix();
    }
  };

  loop = (time: number) => {
    this.animFrameId = requestAnimationFrame(this.loop);
    const dt = Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;

    if (!this.gameState.paused) {
      if (this.assetsLoaded && this.gameState.gameStarted && this.player && this.enemyManager) {
        this.update(dt);
      }
    }

    this.render(time);
  };

  update(dt: number) {
    // Always tick FX timers, even during hitstop, so the freeze actually
    // ends. While frozen, skip every gameplay system but still render.
    this.combatFX.update(dt);
    if (this.combatFX.isFrozen()) return;

    // Poll gamepad first so synthesized key events arrive before player.update.
    this.gamepad.poll();
    this.player.update(dt);
    this.abilitySystem.update(dt);
    const nowSec = Date.now() * 0.001;
    this.sceneBuilder?.animateFlames(nowSec);
    this.sceneBuilder?.updateWater(nowSec, this.camera.position);
    this.sceneBuilder?.updateSky(nowSec, this.camera.aspect);
    this.damageNumbers?.update(dt, this.camera);
    // Stream terrain chunks around the player. The manager early-outs when
    // the player hasn't crossed a chunk boundary, so this is essentially
    // free most frames.
    this.sceneBuilder?.updateStreaming(this.player.position.x, this.player.position.z);

    // ── Fog aura + gloom ─────────────────────────────────────────────────────
    this.fogSystem.update(dt, this.player.position, this.camera.position, nowSec);

    // ── Rain ─────────────────────────────────────────────────────────────────
    this.rainSystem.update(dt, this.camera.position, this.player.position.y);

    // ── Fog of war — reveal around player ────────────────────────────────────
    getFogOfWar().reveal(this.player.position.x, this.player.position.z);

    // ── Resource nodes — mesh visibility within 100 m ─────────────────────────
    getResourceSystem().update(
      this.player.position.x, this.player.position.z, Date.now(),
    );

    // ── NPC manager — goals + render culling ─────────────────────────────────
    const npcMgr = getNPCManager();
    npcMgr.playerPositions[0] = this.player.position;
    npcMgr.update(dt);

    // Keep the shadow-casting sun centred on the player so shadows don't
    // pop out of view at ±70m from the world origin.
    this.sceneBuilder?.followPlayer(
      this.player.position.x,
      this.player.position.y,
      this.player.position.z,
    );
    this.enemyManager.update(dt, this.player.position, this.wave);

    const activeWeapon = this.player.equippedWeapons[this.player.activeWeaponIndex];
    const isGun = activeWeapon.type === 'gun';

    if (isGun && this.player.gunFirePending) {
      this.player.gunFirePending = false;
      const isShotgun = activeWeapon.id === 'hellfire_shotgun';
      if (isShotgun) {
        for (let i = 0; i < 6; i++) this.fireBullet(0.28);
      } else {
        this.fireBullet(0);
      }
    }

    this.updateBullets(dt);

    if (this.lootManager) {
      this.lootManager.update(dt, performance.now() * 0.001, this.player.position);
    }

    // Melee swing: damage applies once per swing during the active window.
    // Per-combo-step parameters (arc, range, damage) come from the player.
    if (!isGun && this.player.isAttacking && this.player.meleeHitPending
        && this.player.attackTimer < this.player.attackAnimTimer * 0.6) {
      const fwd = this.player.getForwardDir();
      const combo = this.player.getComboParams();
      const isHeavy = activeWeapon.type === 'axe' || activeWeapon.type === 'mace' || activeWeapon.range >= 3;
      const knockback = (isHeavy ? 7 : 3) * (combo.isFinisher ? 1.6 : 1);
      const hits = this.enemyManager.checkPlayerAttack(
        this.player.position, fwd,
        this.player.getAttackRange() * combo.rangeMul,
        this.player.getAttackDamage() * combo.damageMul,
        false,
        knockback,
        combo.arcDot,
      );
      if (hits > 0) {
        // Only consume the swing on a hit so an enemy sliding into range
        // mid-swing still gets clipped — a single swing still only hits any
        // given enemy once because checkPlayerAttack is called per-enemy
        // within one frame.
        this.player.meleeHitPending = false;
        // Hitstop only on heavy weapons or the finisher of the combo —
        // light hits stay snappy. Shake scales with weight so a finisher
        // really thumps.
        if (isHeavy || combo.isFinisher) {
          this.combatFX.hitStop(combo.isFinisher ? 5 : 3);
          this.combatFX.shake(0.18 * (combo.isFinisher ? 1.5 : 1), 0.18);
        } else {
          this.combatFX.shake(0.07, 0.12);
        }
      }
    }
    // Always close the swing window when the swing finishes, even if it
    // never connected, so the next click starts a fresh swing.
    if (!this.player.isAttacking) this.player.meleeHitPending = false;

    const enemyDamage = this.enemyManager.checkEnemyAttack(this.player.position);
    if (enemyDamage > 0) {
      this.player.takeDamage(enemyDamage);
      this.audio.play('damage');
      this.onStatsUpdate?.(this.playerStats);
      // Noise sphere damage flash at player position
      this.abilitySystem.flashNoiseSphere(
        this.player.position.clone().add(new THREE.Vector3(0, 1, 0)),
        'damage',
        0.6,
      );
    }

    const activeEnemies = this.enemyManager.enemies.filter(e => e.state !== 'dead');
    const enemyPositions = activeEnemies.map(e => e.mesh.position);
    this.abilitySystem.checkProjectileHits(enemyPositions, (index, damage) => {
      const enemy = activeEnemies[index];
      if (enemy) {
        enemy.health -= damage;
        this.damageNumbers?.spawn(enemy.mesh.position, damage, { crit: true });
        this.audio.play('hit');
        if (enemy.health <= 0) this.enemyManager.killEnemy(enemy);
      }
    });

    // Auto-save tick
    if (this.gameState.gameStarted && !this.gameState.paused) {
      getSaveGameService().tick(dt, () => this._collectSaveData());
    }

    this.waveTimer += dt;
    if (this.waveTimer >= this.waveCooldown && this.enemyManager.getEnemyCount() < 4) {
      this.wave++;
      this.waveTimer = 0;
      this.gameState.wave = this.wave;
      this.enemyManager.spawnWave(this.wave);
      this.onGameStateUpdate?.(this.gameState);
    }

    this.onCameraModeChange?.(this.player.cameraMode);

    if (this.playerStats.health <= 0) {
      this.gameState.paused = true;
      this.onGameStateUpdate?.(this.gameState);
    }
  }

  render(_time: number) {
    this.perfMonitor.begin();
    // Apply screen shake by temporarily offsetting the camera. Restore
    // afterwards so it doesn't accumulate across frames or interfere with
    // PlayerController's camera math.
    const shake = this.combatFX.getOffset();
    const hasShake = shake.lengthSq() > 0;
    if (hasShake) this.camera.position.add(shake);
    this.renderer.render(this.scene, this.camera);
    if (hasShake) this.camera.position.sub(shake);
    this.perfMonitor.end();
  }

  start() {
    this.lastTime = performance.now();
    this.animFrameId = requestAnimationFrame(this.loop);
  }

  _collectSaveData() {
    return {
      version:   1,
      sessionId: getSaveGameService().getSessionId(),
      timestamp: Date.now(),
      stats:     { ...this.playerStats },
      wave:      this.wave,
      score:     this.gameState.score,
      position:  { x: this.player?.position.x ?? 0, z: this.player?.position.z ?? 0 },
      character: this.characterConfig,
      inventory: this.inventory
        ? this.inventory.bag.map(item => ({ id: item.defId, qty: 1, uid: item.uid }))
        : [],
    };
  }

  dispose() {
    getSaveGameService().stopAutoSave();
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('keydown', this.handleAbilityKey);
    document.removeEventListener('keydown', this.handleMenuKey);
    this.bullets.forEach(b => { this.scene.remove(b.mesh); (b.mesh.material as THREE.Material).dispose(); });
    this.bullets = [];
    if (this.rainSystem) this.rainSystem.dispose();
    if (this.player) this.player.dispose();
    this.abilitySystem.dispose();
    if (this.enemyManager) this.enemyManager.dispose();
    if (this.lootManager) this.lootManager.dispose();
    if (this.damageNumbers) this.damageNumbers.dispose();
    if (this.debugPanel) this.debugPanel.dispose();
    this.gamepad.dispose();
    this.audio.dispose();
    this.assetManager.dispose();
    this.perfMonitor.dispose();
    this.renderer.dispose();
    try { document.exitPointerLock(); } catch (_) {}
  }
}
