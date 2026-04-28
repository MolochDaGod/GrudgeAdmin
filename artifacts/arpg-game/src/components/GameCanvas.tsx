import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameEngine } from '../game/GameEngine';
import { PlayerStats, GameState, AbilityDef, WeaponStats } from '../game/types';
import { INITIAL_PLAYER_STATS, ABILITIES, SKILL_TREE, WEAPONS } from '../game/constants';
import { CharacterConfig, DEFAULT_CHARACTER_CONFIG } from '../game/CharacterConfig';
import { HUD } from './HUD';
import { MainPanel } from './MainPanel';
import { SkillTree } from './SkillTree';
import { PauseMenu } from './PauseMenu';
import { EquipmentPanel } from './EquipmentPanel';
import { PickupToast } from './PickupToast';
import { HotkeyHelp } from './HotkeyHelp';
import { SurvivalHUD } from './SurvivalHUD';
import { SurvivalInventory } from './SurvivalInventory';
import { CraftingPanel } from './CraftingPanel';
import { BuildMenu } from './BuildMenu';
import { ItemDef, ItemStats, InventoryItem, EquipSlot } from '../game/Items';
import { EquippedSet } from '../game/Inventory';
import { SURVIVAL_ITEMS } from '../game/survival/SurvivalItems';
import { RECIPES, CraftingStation } from '../game/survival/Recipes';
import { Minimap } from '../game/ui/Minimap';

function checkWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return !!gl;
  } catch {
    return false;
  }
}

interface GameCanvasProps {
  characterConfig?: CharacterConfig;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ characterConfig = DEFAULT_CHARACTER_CONFIG }) => {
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
  const [playerYaw, setPlayerYaw] = useState(0);
  const [gloom, setGloom] = useState(0);

  // ----- Survival systems (UI state lives here until the engine takes over) -----
  // Seeded with starter loadout so the panels show real content immediately.
  const [survivalStacks, setSurvivalStacks] = useState<Array<{ itemId: string; count: number }>>([
    { itemId: 'bandage',      count: 3 },
    { itemId: 'bottle_full',  count: 1 },
    { itemId: 'apple',        count: 2 },
    { itemId: 'wood_chopped', count: 6 },
    { itemId: 'rock_2',       count: 4 },
    { itemId: 'branch_b',     count: 4 },
    { itemId: 'duct_tape',    count: 2 },
    { itemId: 'knife',        count: 1 },
    { itemId: 'lighter',      count: 1 },
    { itemId: 'flashlight',   count: 1 },
  ]);
  const [survivalCap] = useState(32);
  const [survivalInvOpen, setSurvivalInvOpen] = useState(false);
  const [craftingOpen, setCraftingOpen] = useState(false);
  const [buildMenuOpen, setBuildMenuOpen] = useState(false);
  const [selectedBuildItem, setSelectedBuildItem] = useState<string | null>(null);
  const [nearbyStations] = useState<CraftingStation[]>(['workbench']); // placeholder until proximity wired

  useEffect(() => {
    if (!canvasRef.current) return;
    if (!checkWebGL()) {
      setWebglError(true);
      return;
    }
    let engine: GameEngine;
    try {
      engine = new GameEngine(canvasRef.current, characterConfig);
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
        setPlayerYaw((engine.player as any).yaw ?? 0);
      }
      if (engine.fogSystem) {
        setGloom((engine.fogSystem as any).gloom ?? 0);
      }
    }, 150);

    engine.start();

    return () => {
      clearInterval(cdInterval);
      engine.dispose();
      engineRef.current = null;
    };
  }, [characterConfig]);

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

  // ---------- Survival panel handlers ----------
  /** Apply a recipe: deduct inputs, add outputs. Re-validates station +
   *  inputs on the engine side so the UI gating can't be circumvented by
   *  stale state. */
  const handleCraft = useCallback((recipeId: string) => {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    if (recipe.station !== 'none' && !nearbyStations.includes(recipe.station)) return;
    setSurvivalStacks((prev) => {
      // Verify inputs again (UI may be stale).
      for (const inp of recipe.inputs) {
        const have = prev.find((s) => s.itemId === inp.itemId)?.count ?? 0;
        if (inp.qty === 0 ? have <= 0 : have < inp.qty) return prev;
      }
      // Deduct
      let next = prev
        .map((s) => {
          const need = recipe.inputs.find((i) => i.itemId === s.itemId);
          if (!need || need.qty === 0) return s;
          return { ...s, count: s.count - need.qty };
        })
        .filter((s) => s.count > 0);
      // Add outputs
      for (const out of recipe.outputs) {
        const idx = next.findIndex((s) => s.itemId === out.itemId);
        if (idx >= 0) next[idx] = { ...next[idx], count: next[idx].count + out.qty };
        else next = [...next, { itemId: out.itemId, count: out.qty }];
      }
      return next;
    });
  }, []);

  /** Consume an item: apply its consume effects to player stats and decrement
   *  the stack.  No-op for non-consumables.
   *
   *  Mutates `engine.playerStats` directly (the engine is the source of truth
   *  for vitals and pushes them via onStatsUpdate). Without this, the engine's
   *  next regen tick would overwrite our React-only changes. */
  const handleSurvivalUse = useCallback((itemId: string) => {
    const def = SURVIVAL_ITEMS[itemId];
    // `consume` may be present-but-empty for items that need preparation
    // (e.g. sealed cans) — treat those as non-usable.
    if (!def?.consume) return;
    const eff = def.consume;
    const hasEffect =
      eff.health !== undefined || eff.hunger !== undefined ||
      eff.thirst !== undefined || eff.stamina !== undefined ||
      eff.temperature !== undefined || eff.bleed !== undefined ||
      eff.infection !== undefined;
    if (!hasEffect) return;

    const ps = engineRef.current?.playerStats;
    if (ps) {
      ps.health      = Math.max(0, Math.min(ps.maxHealth,  ps.health  + (eff.health  ?? 0)));
      ps.hunger      = Math.max(0, Math.min(ps.maxHunger,  ps.hunger  + (eff.hunger  ?? 0)));
      ps.thirst      = Math.max(0, Math.min(ps.maxThirst,  ps.thirst  + (eff.thirst  ?? 0)));
      ps.stamina     = Math.max(0, Math.min(ps.maxStamina, ps.stamina + (eff.stamina ?? 0)));
      ps.temperature = ps.temperature + (eff.temperature ?? 0) * 0.1;
      if (eff.bleed === -1)     ps.bleeding = false;
      if (eff.infection === -1) ps.infected = false;
      else if (eff.infection === 1) ps.infected = true;
      setStats({ ...ps });
    }
    setSurvivalStacks((prev) =>
      prev
        .map((s) => (s.itemId === itemId ? { ...s, count: s.count - 1 } : s))
        .filter((s) => s.count > 0),
    );
  }, []);

  /** Toggle a survival panel and keep pointer-lock + pause coherent.
   *  - Only one survival modal open at a time.
   *  - When ANY survival panel is open we must release pointer lock so the
   *    user can actually click items, and pause the engine so player input
   *    isn't fighting the UI. Closing reverses both.
   *  - Any other modal (skill tree, equipment, pause menu, main menu) takes
   *    precedence — survival hotkeys are no-ops while those are open to
   *    avoid stacked modals. */
  const toggleSurvivalPanel = useCallback(
    (panel: 'inv' | 'craft' | 'build') => {
      if (!engineRef.current) return;
      if (gameState.mainMenuOpen || gameState.skillTreeOpen ||
          gameState.inventoryOpen || gameState.paused) return;

      const isOpening =
        (panel === 'inv'   && !survivalInvOpen) ||
        (panel === 'craft' && !craftingOpen) ||
        (panel === 'build' && !buildMenuOpen);

      // Always close the others — only one survival modal at a time.
      setSurvivalInvOpen(panel === 'inv'   ? !survivalInvOpen   : false);
      setCraftingOpen  (panel === 'craft' ? !craftingOpen     : false);
      setBuildMenuOpen (panel === 'build' ? !buildMenuOpen    : false);

      if (isOpening) {
        // Drop pointer lock so the cursor is visible and clickable.
        if (document.pointerLockElement) document.exitPointerLock();
        engineRef.current.gameState.paused = true;
        setGameState((p) => ({ ...p, paused: true }));
      } else {
        // Closing: only re-acquire lock + unpause if no other modal opened.
        engineRef.current.gameState.paused = false;
        setGameState((p) => ({ ...p, paused: false }));
        canvasRef.current?.requestPointerLock();
      }
    },
    [
      gameState.mainMenuOpen, gameState.skillTreeOpen,
      gameState.inventoryOpen, gameState.paused,
      survivalInvOpen, craftingOpen, buildMenuOpen,
    ],
  );

  /** Close any open survival panel and return to gameplay. */
  const closeAllSurvivalPanels = useCallback(() => {
    if (!engineRef.current) return;
    if (!survivalInvOpen && !craftingOpen && !buildMenuOpen) return;
    setSurvivalInvOpen(false);
    setCraftingOpen(false);
    setBuildMenuOpen(false);
    engineRef.current.gameState.paused = false;
    setGameState((p) => ({ ...p, paused: false }));
    canvasRef.current?.requestPointerLock();
  }, [survivalInvOpen, craftingOpen, buildMenuOpen]);

  // Tab = inventory, C = craft, B = build (case-insensitive).
  // Listens at window level so the user doesn't have to click the canvas first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!gameState.gameStarted || gameState.mainMenuOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      // Suppress survival hotkeys when any other modal owns input.
      if (gameState.skillTreeOpen || gameState.inventoryOpen) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Tab') {
        e.preventDefault();
        toggleSurvivalPanel('inv');
      } else if (key === 'c') {
        toggleSurvivalPanel('craft');
      } else if (key === 'b') {
        toggleSurvivalPanel('build');
      } else if (e.code === 'Escape') {
        closeAllSurvivalPanels();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    gameState.gameStarted, gameState.mainMenuOpen,
    gameState.skillTreeOpen, gameState.inventoryOpen,
    toggleSurvivalPanel, closeAllSurvivalPanels,
  ]);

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
          isAiming={engineRef.current?.player?.isAiming ?? false}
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

      {/* Survival vitals — always visible during gameplay. */}
      {gameState.gameStarted && !gameState.mainMenuOpen && (
        <SurvivalHUD stats={stats} />
      )}

      {/* Exploration minimap — bottom-right, visible during gameplay. */}
      {gameState.gameStarted && !gameState.mainMenuOpen && (
        <Minimap
          playerX={playerPos.x}
          playerZ={playerPos.z}
          playerYaw={playerYaw}
          gloom={gloom}
        />
      )}

      {/* Survival inventory — Tab to toggle. */}
      {survivalInvOpen && (
        <SurvivalInventory
          stacks={survivalStacks}
          capacity={survivalCap}
          onUse={handleSurvivalUse}
          onClose={closeAllSurvivalPanels}
        />
      )}

      {/* Crafting — C to toggle. */}
      {craftingOpen && (
        <CraftingPanel
          stacks={survivalStacks}
          nearbyStations={nearbyStations}
          onCraft={handleCraft}
          onClose={closeAllSurvivalPanels}
        />
      )}

      {/* Build menu — B to toggle. Stays mounted over gameplay (HUD-style). */}
      {buildMenuOpen && (
        <BuildMenu
          stacks={survivalStacks}
          selectedItemId={selectedBuildItem}
          onSelect={setSelectedBuildItem}
          onClose={closeAllSurvivalPanels}
        />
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
