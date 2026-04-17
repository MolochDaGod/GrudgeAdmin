import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameEngine } from '../game/GameEngine';
import { PlayerStats, GameState, AbilityDef, WeaponStats } from '../game/types';
import { INITIAL_PLAYER_STATS, ABILITIES, SKILL_TREE, WEAPONS } from '../game/constants';
import { HUD } from './HUD';
import { MainPanel } from './MainPanel';
import { SkillTree } from './SkillTree';
import { PauseMenu } from './PauseMenu';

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

  // Init engine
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

    // Cooldown polling
    const cdInterval = setInterval(() => {
      if (engine.abilitySystem) {
        const cds: Record<string, number> = {};
        ABILITIES.forEach(a => {
          cds[a.id] = Math.max(0, engine.abilitySystem.getCooldown(a.id));
        });
        setCooldowns(cds);
      }
    }, 100);

    engine.start();

    return () => {
      clearInterval(cdInterval);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartGame = useCallback(() => {
    // React owns the state transition — never depend on engine callback for this
    setGameState(prev => ({
      ...prev,
      mainMenuOpen: false,
      gameStarted: true,
      paused: false,
    }));
    // Signal engine to begin gameplay (spawn waves, request pointer lock)
    setTimeout(() => {
      engineRef.current?.startGameplay();
    }, 0);
  }, []);

  const handleWeaponSelect = useCallback((slot: 0 | 1, weapon: WeaponStats) => {
    setEquippedWeapons(prev => {
      const next: [WeaponStats, WeaponStats] = [...prev] as [WeaponStats, WeaponStats];
      next[slot] = weapon;
      if (engineRef.current) {
        engineRef.current.player.equippedWeapons = next;
        engineRef.current.player.buildWeaponMesh();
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
    if (!engineRef.current) return;
    // Full reload for simplicity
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
    const playerStats = player.stats;

    // Apply stat bonus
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
        background: '#050c14',
        color: '#fff', fontFamily: 'monospace',
        textAlign: 'center', gap: '16px',
      }}>
        <div style={{ fontSize: '48px' }}>⚔️</div>
        <div style={{ fontSize: '24px', fontWeight: 'bold', color: '#ff6b35' }}>DUNGEON BLADE</div>
        <div style={{ fontSize: '14px', color: '#aaa', maxWidth: '400px', lineHeight: 1.6 }}>
          WebGL is required to run this 3D game. Please open this in a modern browser with hardware acceleration enabled.
        </div>
        <div style={{ fontSize: '12px', color: '#666', marginTop: '8px' }}>
          Try: Chrome, Firefox, Edge or Safari with GPU enabled
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', background: '#000' }}>
      <canvas
        ref={canvasRef}
        style={{ display: 'block', width: '100%', height: '100%' }}
        onClick={handleCanvasClick}
      />

      {/* Main Menu / Character Setup */}
      {gameState.mainMenuOpen && (
        <MainPanel
          onStartGame={handleStartGame}
          onWeaponSelect={handleWeaponSelect}
          equippedWeapons={equippedWeapons}
          stats={stats}
        />
      )}

      {/* HUD - shown when game is running */}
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
        />
      )}

      {/* Skill Tree */}
      {gameState.skillTreeOpen && (
        <SkillTree
          stats={stats}
          onSkillUpgrade={handleSkillUpgrade}
          onClose={handleCloseSkillTree}
        />
      )}

      {/* Pause Menu */}
      {gameState.paused && !gameState.skillTreeOpen && !gameState.mainMenuOpen && (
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
