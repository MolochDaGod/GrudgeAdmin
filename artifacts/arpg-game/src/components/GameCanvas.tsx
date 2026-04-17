import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameEngine } from '../game/GameEngine';
import { PlayerStats, GameState, AbilityDef, WeaponStats } from '../game/types';
import { INITIAL_PLAYER_STATS, ABILITIES, SKILL_TREE, WEAPONS } from '../game/constants';
import { HUD } from './HUD';
import { MainPanel } from './MainPanel';
import { SkillTree } from './SkillTree';
import { PauseMenu } from './PauseMenu';
import { EquipmentPanel } from './EquipmentPanel';
import { PickupToast } from './PickupToast';
import { HotkeyHelp } from './HotkeyHelp';
import { ItemDef, ItemStats, InventoryItem, EquipSlot } from '../game/Items';
import { EquippedSet } from '../game/Inventory';

function checkWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return !!gl;
  } catch {
    return false;
  }
}

export const GameCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [assetsReady, setAssetsReady] = useState(false);

  const [stats, setStats] = useState<PlayerStats>({ ...INITIAL_PLAYER_STATS });
  const [gameState, setGameState] = useState<GameState>({
    paused: false,
    mainMenuOpen: true,
    skillTreeOpen: false,
    inventoryOpen: false,
    killCount: 0,
    score: 0,
    wave: 1,
    gameStarted: false,
  });
  const [abilities, setAbilities] = useState<AbilityDef[]>(ABILITIES.map(a => ({ ...a })));
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [cameraMode, setCameraMode] = useState('arpg');
  const [equippedWeapons, setEquippedWeapons] = useState<[WeaponStats, WeaponStats]>([WEAPONS[0], WEAPONS[2]]);
  const [bag, setBag] = useState<InventoryItem[]>([]);
  const [equipped, setEquipped] = useState<EquippedSet>({});
  const [bagCap, setBagCap] = useState(24);
  const [totalStats, setTotalStats] = useState<ItemStats>({});
  const [pickups, setPickups] = useState<ItemDef[]>([]);
  const [playerPos, setPlayerPos] = useState<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 0 });

  useEffect(() => {
    if (!canvasRef.current) return;
    if (!checkWebGL()) {
      setWebglError(true);
      return;
    }
    let engine: GameEngine;
    try {
      engine = new GameEngine(canvasRef.current);
    } catch (err) {
      console.error('Failed to initialize game:', err);
      setWebglError(true);
      return;
    }
    engineRef.current = engine;

    engine.onStatsUpdate = (s) => setStats({ ...s });
    engine.onGameStateUpdate = (gs) => setGameState({ ...gs });
    engine.onAbilityCooldown = (id, remaining) => {
      setCooldowns(prev => ({ ...prev, [id]: remaining }));
    };
    engine.onCameraModeChange = (mode) => setCameraMode(mode);
    engine.onLoadProgress = (fraction) => setLoadProgress(Math.min(fraction, 1));
    engine.onAssetsLoaded = () => {
      setLoadProgress(1);
      setAssetsReady(true);
    };
    engine.onInventoryUpdate = () => {
      const inv = engine.inventory;
      if (!inv) return;
      const snap = inv.snapshot();
      setBag(snap.bag);
      setEquipped(snap.equipped);
      setBagCap(snap.bagCap);
      setTotalStats(inv.getTotalStats());
    };
    engine.onItemPickup = (def) => {
      setPickups((prev) => [...prev.slice(-9), def]);
    };

    const cdInterval = setInterval(() => {
      if (engine.abilitySystem) {
        const cds: Record<string, number> = {};
        ABILITIES.forEach(a => {
          cds[a.id] = Math.max(0, engine.abilitySystem.getCooldown(a.id));
        });
        setCooldowns(cds);
      }
      if (engine.player) {
        const p = engine.player.position;
        setPlayerPos({ x: p.x, y: p.y, z: p.z });
      }
    }, 150);

    engine.start();

    return () => {
      clearInterval(cdInterval);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartGame = useCallback(() => {
    if (!assetsReady) return;
    setGameState(prev => ({
      ...prev,
      mainMenuOpen: false,
      gameStarted: true,
      paused: false,
    }));
    setTimeout(() => {
      // Use startGame(), not startGameplay(): the former also flips
      // engine.gameState.gameStarted = true, which is the gate the render
      // loop checks before calling update() each frame. Without it, movement,
      // camera updates, gravity etc. are all silently skipped.
      engineRef.current?.startGame();
    }, 0);
  }, [assetsReady]);

  const handleWeaponSelect = useCallback((slot: 0 | 1, weapon: WeaponStats) => {
    setEquippedWeapons(prev => {
      const next: [WeaponStats, WeaponStats] = [...prev] as [WeaponStats, WeaponStats];
      next[slot] = weapon;
      const player = engineRef.current?.player;
      if (player) {
        player.equippedWeapons = next;
        player.buildWeaponMesh();
      }
      return next;
    });
  }, []);

  const handleResume = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.gameState.paused = false;
    setGameState(prev => ({ ...prev, paused: false }));
    canvasRef.current?.requestPointerLock();
  }, []);

  const handleRestart = useCallback(() => {
    window.location.reload();
  }, []);

  const handleOpenSkillTree = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.gameState.skillTreeOpen = true;
    engineRef.current.gameState.paused = true;
    setGameState(prev => ({ ...prev, skillTreeOpen: true, paused: true }));
  }, []);

  const handleSkillUpgrade = useCallback((nodeId: string) => {
    const node = SKILL_TREE.find(n => n.id === nodeId);
    if (!node || !engineRef.current) return;
    const player = engineRef.current.player;
    if (!player) return;
    const playerStats = player.stats;

    if (node.stat === 'strength') playerStats.strength += node.bonusPerLevel;
    if (node.stat === 'agility') {
      playerStats.agility += node.bonusPerLevel;
      player.moveSpeed += node.bonusPerLevel * 0.05;
    }
    if (node.stat === 'intelligence') {
      playerStats.intelligence += node.bonusPerLevel;
      playerStats.maxMana += node.bonusPerLevel;
    }
    if (node.stat === 'endurance') {
      playerStats.endurance += node.bonusPerLevel;
      playerStats.maxHealth += node.bonusPerLevel;
    }
    if (node.stat === 'ability' && node.abilityId) {
      engineRef.current.abilitySystem.unlockAbility(node.abilityId);
      setAbilities(prev => prev.map(a =>
        a.id === node.abilityId ? { ...a, unlocked: true } : a
      ));
    }

    playerStats.skillPoints--;
    setStats({ ...playerStats });
  }, []);

  const handleEquip = useCallback((uid: string) => {
    engineRef.current?.inventory?.equipFromBag(uid);
  }, []);
  const handleUnequip = useCallback((slot: EquipSlot) => {
    engineRef.current?.inventory?.unequip(slot);
  }, []);
  const handleDrop = useCallback((uid: string) => {
    engineRef.current?.inventory?.dropFromBag(uid);
  }, []);
  const handleCloseInventory = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.gameState.inventoryOpen = false;
    engineRef.current.gameState.paused = false;
    setGameState(prev => ({ ...prev, inventoryOpen: false, paused: false }));
    canvasRef.current?.requestPointerLock();
  }, []);

  const handleCloseSkillTree = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.gameState.skillTreeOpen = false;
    engineRef.current.gameState.paused = false;
    setGameState(prev => ({ ...prev, skillTreeOpen: false, paused: false }));
    canvasRef.current?.requestPointerLock();
  }, []);

  const handleCanvasClick = () => {
    if (gameState.gameStarted && !gameState.paused) {
      canvasRef.current?.requestPointerLock();
    }
  };

  const isBlocking = engineRef.current?.player?.isBlocking ?? false;

  if (webglError) {
    return (
      <div style={{
        width: '100vw', height: '100vh',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        background: '#050c14', color: '#fff',
        fontFamily: 'monospace', textAlign: 'center', gap: '16px',
      }}>
        <div style={{ fontSize: '48px' }}>⚔️</div>
        <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#ff6b35' }}>DUNGEON BLADE</div>
        <div style={{ fontSize: '14px', color: '#aaa', maxWidth: '400px', lineHeight: 1.6 }}>
          WebGL is required to run this 3D game. Please open this in a modern browser with hardware acceleration enabled.
        </div>
      </div>
    );
  }

  const loadPct = Math.round(loadProgress * 100);

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', background: '#000' }}>
      <canvas
        ref={canvasRef}
        style={{ display: 'block', width: '100%', height: '100%' }}
        onClick={handleCanvasClick}
      />

      {!assetsReady && (
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          background: 'rgba(5,12,20,0.88)',
          zIndex: 100, gap: '20px', pointerEvents: 'none',
        }}>
          <div style={{ fontSize: '36px', fontFamily: 'monospace', fontWeight: 'bold', color: '#ff6b35', letterSpacing: '0.1em' }}>
            DUNGEON BLADE
          </div>
          <div style={{ fontSize: '13px', color: '#8899aa', fontFamily: 'monospace' }}>
            Loading characters & enemies...
          </div>
          <div style={{ width: '280px', height: '6px', background: '#1a2233', borderRadius: '3px', overflow: 'hidden' }}>
            <div style={{
              width: `${loadPct}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #ff6b35, #ff9900)',
              borderRadius: '3px',
              transition: 'width 0.3s ease',
            }} />
          </div>
          <div style={{ fontSize: '12px', color: '#556677', fontFamily: 'monospace' }}>
            {loadPct}%
          </div>
        </div>
      )}

      {gameState.mainMenuOpen && (
        <MainPanel
          onStartGame={handleStartGame}
          onWeaponSelect={handleWeaponSelect}
          equippedWeapons={equippedWeapons}
          stats={stats}
          assetsReady={assetsReady}
        />
      )}

      {gameState.gameStarted && !gameState.mainMenuOpen && (
        <HUD
          stats={stats}
          abilities={abilities}
          cooldowns={cooldowns}
          cameraMode={cameraMode}
          wave={gameState.wave}
          killCount={gameState.killCount}
          score={gameState.score}
          weaponName={equippedWeapons[0].name}
          secondWeaponName={equippedWeapons[1].name}
          isBlocking={isBlocking}
          playerPos={playerPos}
          worldSize={200}
          arenaRadius={28}
        />
      )}

      {gameState.skillTreeOpen && (
        <SkillTree
          stats={stats}
          onSkillUpgrade={handleSkillUpgrade}
          onClose={handleCloseSkillTree}
        />
      )}

      {gameState.gameStarted && !gameState.mainMenuOpen && (
        <PickupToast pickups={pickups} />
      )}

      {/* Always-mounted help overlay — listens for H key itself. */}
      <HotkeyHelp />

      {gameState.inventoryOpen && (
        <EquipmentPanel
          bag={bag}
          bagCap={bagCap}
          equipped={equipped}
          totalStats={totalStats}
          onEquip={handleEquip}
          onUnequip={handleUnequip}
          onDrop={handleDrop}
          onClose={handleCloseInventory}
        />
      )}

      {gameState.paused && !gameState.skillTreeOpen && !gameState.inventoryOpen && !gameState.mainMenuOpen && (
        <PauseMenu
          gameState={gameState}
          stats={stats}
          onResume={handleResume}
          onRestart={handleRestart}
          onOpenSkillTree={handleOpenSkillTree}
        />
      )}
    </div>
  );
};
