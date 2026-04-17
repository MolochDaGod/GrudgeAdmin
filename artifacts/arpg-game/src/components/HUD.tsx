import React from 'react';
import { PlayerStats, AbilityDef } from '../game/types';
import { ABILITIES } from '../game/constants';

interface HUDProps {
  stats: PlayerStats;
  abilities: AbilityDef[];
  cooldowns: Record<string, number>;
  cameraMode: string;
  wave: number;
  killCount: number;
  score: number;
  weaponName: string;
  secondWeaponName: string;
  isBlocking: boolean;
  playerPos?: { x: number; y: number; z: number };
  worldSize?: number;
  arenaRadius?: number;
}

const StatBar: React.FC<{
  value: number;
  max: number;
  color: string;
  label: string;
  icon: string;
}> = ({ value, max, color, label, icon }) => {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div style={{ marginBottom: '6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
        <span style={{ fontSize: '12px' }}>{icon}</span>
        <span style={{ fontSize: '11px', color: '#ccc', fontFamily: 'monospace', minWidth: '60px' }}>
          {Math.floor(value)}/{max}
        </span>
      </div>
      <div style={{
        width: '180px', height: '8px',
        background: 'rgba(0,0,0,0.6)',
        borderRadius: '4px',
        border: '1px solid rgba(255,255,255,0.15)',
        overflow: 'hidden',
      }}>
        <div style={{
          width: `${pct}%`,
          height: '100%',
          background: color,
          borderRadius: '4px',
          transition: 'width 0.15s',
          boxShadow: `0 0 8px ${color}`,
        }} />
      </div>
    </div>
  );
};

const AbilitySlot: React.FC<{
  ability: AbilityDef;
  cooldown: number;
  index: number;
}> = ({ ability, cooldown, index }) => {
  const pct = cooldown > 0 ? cooldown / ability.cooldown : 0;
  const isReady = cooldown <= 0;
  const isUnlocked = ability.unlocked;

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
      <div style={{
        width: '54px', height: '54px',
        background: isUnlocked
          ? isReady ? `rgba(0,0,0,0.7)` : 'rgba(0,0,0,0.85)'
          : 'rgba(0,0,0,0.5)',
        border: `2px solid ${isUnlocked ? (isReady ? ability.color : '#555') : '#333'}`,
        borderRadius: '8px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '22px',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: isReady && isUnlocked ? `0 0 12px ${ability.color}55` : 'none',
        opacity: isUnlocked ? 1 : 0.4,
        cursor: isUnlocked && isReady ? 'pointer' : 'default',
        transition: 'box-shadow 0.2s',
      }}>
        {ability.icon}
        {/* Cooldown overlay */}
        {pct > 0 && (
          <div style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: `${pct * 100}%`,
            background: 'rgba(0,0,0,0.65)',
            borderRadius: '6px',
          }} />
        )}
        {pct > 0 && (
          <div style={{
            position: 'absolute',
            fontSize: '12px',
            fontFamily: 'monospace',
            fontWeight: 'bold',
            color: '#fff',
            textShadow: '0 0 4px black',
            zIndex: 10,
          }}>
            {cooldown.toFixed(1)}
          </div>
        )}
        {!isUnlocked && (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '16px',
          }}>🔒</div>
        )}
      </div>
      <div style={{
        fontSize: '11px',
        color: '#aaa',
        fontFamily: 'monospace',
        textShadow: '0 1px 3px black',
      }}>
        [{index + 1}]
      </div>
    </div>
  );
};

export const HUD: React.FC<HUDProps> = ({
  stats, abilities, cooldowns, cameraMode, wave, killCount, score,
  weaponName, secondWeaponName, isBlocking,
  playerPos, worldSize, arenaRadius,
}) => {
  const xpPercent = (stats.experience / (stats.level * 100)) * 100;

  return (
    <>
      {/* Top HUD - Wave info */}
      <div style={{
        position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)',
        display: 'flex', gap: '20px', alignItems: 'center',
        background: 'rgba(0,0,0,0.6)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: '8px', padding: '8px 20px',
        backdropFilter: 'blur(4px)',
        zIndex: 100,
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '10px', color: '#aaa', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '1px' }}>Wave</div>
          <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#ff6b35', fontFamily: 'monospace' }}>{wave}</div>
        </div>
        <div style={{ width: '1px', height: '30px', background: 'rgba(255,255,255,0.15)' }} />
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '10px', color: '#aaa', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '1px' }}>Kills</div>
          <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#69f0ae', fontFamily: 'monospace' }}>{killCount}</div>
        </div>
        <div style={{ width: '1px', height: '30px', background: 'rgba(255,255,255,0.15)' }} />
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '10px', color: '#aaa', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '1px' }}>Score</div>
          <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#fff176', fontFamily: 'monospace' }}>{score}</div>
        </div>
      </div>

      {/* Top Right - Camera mode & Level */}
      <div style={{
        position: 'fixed', top: '16px', right: '16px',
        background: 'rgba(0,0,0,0.6)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: '8px', padding: '8px 14px',
        textAlign: 'right',
        zIndex: 100,
        backdropFilter: 'blur(4px)',
      }}>
        <div style={{ fontSize: '11px', color: '#aaa', fontFamily: 'monospace', textTransform: 'uppercase' }}>
          {cameraMode === 'first-person' ? '👁 First Person [F1]'
            : cameraMode === 'third-person' ? '🎥 Third Person [F2]'
            : '⚔ ARPG View [F3]'}
        </div>
        <div style={{ fontSize: '13px', color: '#fff176', fontFamily: 'monospace' }}>
          LVL {stats.level} • {stats.skillPoints} SP
        </div>
        <div style={{ fontSize: '10px', color: '#69f0ae', fontFamily: 'monospace' }}>
          [H] Help • [T] Skill • [V] Cam • [F8] Perf • [`] Debug
        </div>
      </div>

      {/* Bottom Left - Player stats */}
      <div style={{
        position: 'fixed', bottom: '90px', left: '16px',
        background: 'rgba(0,0,0,0.7)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: '10px', padding: '14px',
        backdropFilter: 'blur(4px)',
        zIndex: 100,
      }}>
        <StatBar value={stats.health} max={stats.maxHealth} color="#ff4444" label="HP" icon="❤️" />
        <StatBar value={stats.mana} max={stats.maxMana} color="#4466ff" label="Mana" icon="🔮" />
        <StatBar value={stats.stamina} max={stats.maxStamina} color="#ffaa22" label="Stamina" icon="⚡" />
        {/* XP Bar */}
        <div style={{ marginTop: '8px' }}>
          <div style={{ fontSize: '10px', color: '#aaa', fontFamily: 'monospace', marginBottom: '3px' }}>
            EXP {stats.experience}/{stats.level * 100}
          </div>
          <div style={{
            width: '180px', height: '4px',
            background: 'rgba(0,0,0,0.6)',
            borderRadius: '2px',
            border: '1px solid rgba(255,255,255,0.1)',
            overflow: 'hidden',
          }}>
            <div style={{
              width: `${xpPercent}%`,
              height: '100%',
              background: '#fff176',
              boxShadow: '0 0 6px #fff17688',
            }} />
          </div>
        </div>
      </div>

      {/* Bottom Center - Abilities */}
      <div style={{
        position: 'fixed', bottom: '20px', left: '50%', transform: 'translateX(-50%)',
        display: 'flex', gap: '8px', alignItems: 'flex-end',
        zIndex: 100,
      }}>
        {abilities.map((ability, i) => (
          <AbilitySlot
            key={ability.id}
            ability={ability}
            cooldown={cooldowns[ability.id] || 0}
            index={i}
          />
        ))}
      </div>

      {/* Bottom Right - Weapon info */}
      <div style={{
        position: 'fixed', bottom: '20px', right: '16px',
        background: 'rgba(0,0,0,0.7)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: '10px', padding: '12px 16px',
        backdropFilter: 'blur(4px)',
        zIndex: 100,
        textAlign: 'right',
      }}>
        <div style={{ fontSize: '11px', color: '#aaa', fontFamily: 'monospace' }}>EQUIPPED [Q to swap]</div>
        <div style={{ fontSize: '15px', color: '#fff', fontFamily: 'monospace', fontWeight: 'bold', marginTop: '4px' }}>
          ⚔️ {weaponName}
        </div>
        <div style={{ fontSize: '12px', color: '#666', fontFamily: 'monospace', marginTop: '2px' }}>
          {secondWeaponName}
        </div>
      </div>

      {/* Crosshair */}
      <div style={{
        position: 'fixed',
        top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 100,
        pointerEvents: 'none',
      }}>
        {isBlocking ? (
          <div style={{ color: '#69f0ae', fontSize: '20px', textShadow: '0 0 8px #69f0ae' }}>🛡️</div>
        ) : (
          <svg width="22" height="22" viewBox="0 0 22 22">
            <line x1="11" y1="2" x2="11" y2="8" stroke="white" strokeWidth="1.5" opacity="0.8" />
            <line x1="11" y1="14" x2="11" y2="20" stroke="white" strokeWidth="1.5" opacity="0.8" />
            <line x1="2" y1="11" x2="8" y2="11" stroke="white" strokeWidth="1.5" opacity="0.8" />
            <line x1="14" y1="11" x2="20" y2="11" stroke="white" strokeWidth="1.5" opacity="0.8" />
            <circle cx="11" cy="11" r="2" fill="none" stroke="white" strokeWidth="1" opacity="0.8" />
          </svg>
        )}
      </div>

      {/* Position / dimension readout */}
      {playerPos && (
        <div style={{
          position: 'fixed', top: '16px', left: '180px',
          background: 'rgba(0,0,0,0.55)',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: '8px', padding: '6px 12px',
          fontSize: '11px', color: '#cfd8dc',
          fontFamily: 'monospace', lineHeight: '1.5',
          zIndex: 100,
        }}>
          <div style={{ color: '#69f0ae' }}>
            POS X:{playerPos.x.toFixed(1).padStart(7, ' ')} Y:{playerPos.y.toFixed(1).padStart(5, ' ')} Z:{playerPos.z.toFixed(1).padStart(7, ' ')}
          </div>
          {worldSize !== undefined && arenaRadius !== undefined && (
            <div style={{ color: '#888', fontSize: '10px' }}>
              World {worldSize * 2}×{worldSize * 2} • Arena r={arenaRadius} • {Math.sqrt(playerPos.x ** 2 + playerPos.z ** 2) <= arenaRadius ? <span style={{ color: '#fff176' }}>IN ARENA</span> : <span style={{ color: '#ff8a65' }}>HILLS</span>}
            </div>
          )}
        </div>
      )}

      {/* Controls hint */}
      <div style={{
        position: 'fixed', top: '16px', left: '16px',
        background: 'rgba(0,0,0,0.5)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '8px', padding: '8px 12px',
        fontSize: '10px', color: '#888',
        fontFamily: 'monospace',
        lineHeight: '1.6',
        zIndex: 100,
      }}>
        WASD Move • Mouse Aim<br />
        LMB Attack • RMB Block/Parry<br />
        Shift Roll • Space Jump<br />
        Q Swap Weapon • V Camera<br />
        1-5 Abilities • T Skill Tree<br />
        Esc Pause
      </div>
    </>
  );
};
