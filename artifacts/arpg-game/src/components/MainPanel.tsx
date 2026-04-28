import React, { useState } from 'react';
import { WeaponStats, PlayerStats } from '../game/types';
import { WEAPONS } from '../game/constants';
import { WeaponPreview } from './WeaponPreview';
import { CharacterPreview3D } from './CharacterPreview3D';

interface MainPanelProps {
  onStartGame: () => void;
  onWeaponSelect: (slot: 0 | 1, weapon: WeaponStats) => void;
  equippedWeapons: [WeaponStats, WeaponStats];
  stats: PlayerStats;
  assetsReady?: boolean;
}

const ELEM_COLOR: Record<string, string> = {
  fire: '#ff6b35',
  ice: '#4fc3f7',
  lightning: '#fff176',
  none: '#888',
};

const StatBar: React.FC<{ label: string; value: number; max: number; color: string }> = ({
  label, value, max, color,
}) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
    <div style={{ width: '28px', fontSize: '10px', color: '#888', fontFamily: 'monospace', textAlign: 'right' }}>
      {label}
    </div>
    <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
      <div style={{
        height: '100%', width: `${(value / max) * 100}%`,
        background: color, borderRadius: '3px',
        transition: 'width 0.4s',
      }} />
    </div>
    <div style={{ width: '22px', fontSize: '10px', color, fontFamily: 'monospace' }}>{value}</div>
  </div>
);

const WeaponCard: React.FC<{
  weapon: WeaponStats;
  selected: boolean;
  onSelect: () => void;
  badge?: string;
}> = ({ weapon, selected, onSelect, badge }) => (
  <div
    onClick={onSelect}
    style={{
      position: 'relative',
      background: selected
        ? 'linear-gradient(135deg, rgba(255,200,0,0.12), rgba(255,107,53,0.08))'
        : 'rgba(255,255,255,0.03)',
      border: `1.5px solid ${selected ? '#fff176' : 'rgba(255,255,255,0.1)'}`,
      borderRadius: '12px',
      padding: '12px',
      cursor: 'pointer',
      transition: 'all 0.15s',
      width: '130px',
      flexShrink: 0,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '6px',
    }}
    onMouseEnter={e => {
      if (!selected) (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.3)';
    }}
    onMouseLeave={e => {
      if (!selected) (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.1)';
    }}
  >
    {badge && (
      <div style={{
        position: 'absolute', top: '-9px', left: '50%', transform: 'translateX(-50%)',
        background: '#fff176', color: '#000',
        fontSize: '8px', fontWeight: 'bold', fontFamily: 'monospace',
        padding: '2px 8px', borderRadius: '4px', whiteSpace: 'nowrap',
        textTransform: 'uppercase', letterSpacing: '1px',
      }}>
        {badge}
      </div>
    )}
    {selected && (
      <div style={{
        position: 'absolute', top: '6px', right: '6px',
        width: '8px', height: '8px', borderRadius: '50%',
        background: '#fff176', boxShadow: '0 0 6px #fff176',
      }} />
    )}

    <WeaponPreview weapon={weapon} size={80} />

    <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#fff', fontFamily: 'monospace', textAlign: 'center', lineHeight: 1.2 }}>
      {weapon.name}
    </div>
    <div style={{ fontSize: '9px', color: ELEM_COLOR[weapon.element || 'none'], fontFamily: 'monospace' }}>
      {weapon.element !== 'none' ? `✦ ${weapon.element?.toUpperCase()}` : weapon.type.toUpperCase()}
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', width: '100%', marginTop: '2px' }}>
      {[
        { k: 'DMG', v: weapon.damage, c: '#ff6b35' },
        { k: 'SPD', v: weapon.speed.toFixed(1), c: '#69f0ae' },
        { k: 'RNG', v: weapon.range.toFixed(0), c: '#4fc3f7' },
      ].map(s => (
        <div key={s.k} style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '8px', color: '#555', fontFamily: 'monospace' }}>{s.k}</div>
          <div style={{ fontSize: '11px', fontWeight: 'bold', color: s.c, fontFamily: 'monospace' }}>{s.v}</div>
        </div>
      ))}
    </div>
  </div>
);

const CameraCard: React.FC<{
  label: string; key2: string; desc: string; icon: string; active: boolean; onClick: () => void;
}> = ({ label, key2, desc, icon, active, onClick }) => (
  <div
    onClick={onClick}
    style={{
      background: active ? 'rgba(79,195,247,0.12)' : 'rgba(255,255,255,0.04)',
      border: `1.5px solid ${active ? '#4fc3f7' : 'rgba(255,255,255,0.1)'}`,
      borderRadius: '10px', padding: '12px 16px',
      cursor: 'pointer', textAlign: 'center',
      transition: 'all 0.15s', flex: 1,
    }}
  >
    <div style={{ fontSize: '22px', marginBottom: '4px' }}>{icon}</div>
    <div style={{ fontSize: '11px', fontWeight: 'bold', color: active ? '#4fc3f7' : '#ccc', fontFamily: 'monospace' }}>{label}</div>
    <div style={{ fontSize: '9px', color: '#666', fontFamily: 'monospace', marginTop: '2px' }}>{desc}</div>
    <div style={{
      marginTop: '6px', padding: '2px 6px',
      background: active ? 'rgba(79,195,247,0.2)' : 'rgba(255,255,255,0.06)',
      borderRadius: '4px',
      fontSize: '9px', color: active ? '#4fc3f7' : '#555',
      fontFamily: 'monospace', display: 'inline-block',
    }}>
      {key2}
    </div>
  </div>
);

export const MainPanel: React.FC<MainPanelProps> = ({
  onStartGame, onWeaponSelect, equippedWeapons, stats, assetsReady = true
}) => {
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [defaultCamera, setDefaultCamera] = useState<'first-person' | 'third-person' | 'arpg'>('arpg');

  const meleeWeapons = WEAPONS.filter(w => w.type !== 'gun');
  const gunWeapons = WEAPONS.filter(w => w.type === 'gun');

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'radial-gradient(ellipse at 50% 0%, #0d1b2a 0%, #030810 100%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'flex-start',
      overflowY: 'auto',
      zIndex: 300,
      fontFamily: 'monospace',
      paddingBottom: '24px',
    }}>
      {/* Scanlines overlay */}
      <div style={{
        position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 1,
        backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.08) 2px, rgba(0,0,0,0.08) 4px)',
      }} />

      {/* Header */}
      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '28px 0 16px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <img
          src="/bosslogo.png"
          alt="Grudge Nexus"
          style={{
            width: 90, height: 90, objectFit: 'contain', marginBottom: 10,
            filter: 'drop-shadow(0 0 18px rgba(201,149,10,0.7)) drop-shadow(0 0 6px #000)',
          }}
        />
        <div style={{
          fontSize: '10px', letterSpacing: '8px', color: '#c9950a',
          textTransform: 'uppercase', marginBottom: '6px',
          fontFamily: '"Cinzel", serif',
        }}>
          ◆ Massive Survival ◆
        </div>
        <div style={{
          fontSize: '52px', fontWeight: '900',
          background: 'linear-gradient(135deg, #c9950a, #ffe47a, #a0700a)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          letterSpacing: '5px', lineHeight: 1,
          fontFamily: '"Cinzel", serif',
          textShadow: 'none',
        }}>
          GRUDGE NEXUS
        </div>
        <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #c9950a, transparent)', margin: '10px auto 0', width: '340px' }} />
      </div>

      {/* Main content */}
      <div style={{
        position: 'relative', zIndex: 2,
        display: 'flex', gap: '24px', alignItems: 'flex-start',
        padding: '0 24px', maxWidth: '1100px', width: '100%',
      }}>

        {/* LEFT: Character */}
        <div style={{
          background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px', padding: '20px',
          minWidth: '180px',
        }}>
          <div style={{ fontSize: '10px', color: '#666', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '14px' }}>
            Character
          </div>

          {/* Character preview — real 3D model on a turntable */}
          <div style={{
            width: '140px', height: '210px',
            background: 'radial-gradient(ellipse at center, rgba(79,195,247,0.08), rgba(0,0,0,0.5))',
            border: '1px solid rgba(79,195,247,0.15)',
            borderRadius: '12px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start',
            marginBottom: '14px', position: 'relative', overflow: 'hidden',
          }}>
            <CharacterPreview3D modelPath="/models/characters/male_survivor_1.glb" width={140} height={170} />
            <div style={{ fontSize: '10px', color: '#4fc3f7', marginTop: '2px' }}>Retro Survivor</div>
            <div style={{ fontSize: '9px', color: '#555' }}>Level {stats.level}</div>
            {/* corner accents */}
            {[['0','0'],['0','auto'],['auto','0'],['auto','auto']].map(([t,b], i) => (
              <div key={i} style={{
                position: 'absolute',
                top: t === '0' ? '6px' : 'auto', bottom: b === 'auto' ? '6px' : 'auto',
                left: i < 2 ? '6px' : 'auto', right: i >= 2 ? '6px' : 'auto',
                width: '10px', height: '10px',
                borderTop: t === '0' ? '1.5px solid #4fc3f7' : 'none',
                borderBottom: b === 'auto' ? '1.5px solid #4fc3f7' : 'none',
                borderLeft: i < 2 ? '1.5px solid #4fc3f7' : 'none',
                borderRight: i >= 2 ? '1.5px solid #4fc3f7' : 'none',
              }} />
            ))}
          </div>

          {/* Stats */}
          <StatBar label="STR" value={stats.strength} max={50} color="#ff6b35" />
          <StatBar label="AGI" value={stats.agility} max={50} color="#69f0ae" />
          <StatBar label="INT" value={stats.intelligence} max={50} color="#4fc3f7" />
          <StatBar label="END" value={stats.endurance} max={50} color="#fff176" />

          <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#666', marginBottom: '3px' }}>
              <span>HP</span><span style={{ color: '#ff6b35' }}>{stats.maxHealth}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#666', marginBottom: '3px' }}>
              <span>MP</span><span style={{ color: '#4fc3f7' }}>{stats.maxMana}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#666' }}>
              <span>SP</span><span style={{ color: '#fff176' }}>{stats.skillPoints} pts</span>
            </div>
          </div>
        </div>

        {/* CENTER: Weapon loadout */}
        <div style={{ flex: 1 }}>
          {/* Equipped slots */}
          <div style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '16px', padding: '20px',
            marginBottom: '16px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ fontSize: '10px', color: '#666', letterSpacing: '2px', textTransform: 'uppercase' }}>
                Weapon Loadout
              </div>
              <div style={{ fontSize: '9px', color: '#555' }}>Press Q in-game to swap</div>
            </div>

            {/* Slot tabs */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              {([0, 1] as const).map(slot => (
                <button
                  key={slot}
                  onClick={() => setActiveSlot(slot)}
                  style={{
                    padding: '7px 20px',
                    background: activeSlot === slot
                      ? 'linear-gradient(135deg, rgba(255,200,0,0.2), rgba(255,107,53,0.15))'
                      : 'rgba(255,255,255,0.04)',
                    border: `1.5px solid ${activeSlot === slot ? '#fff176' : 'rgba(255,255,255,0.1)'}`,
                    borderRadius: '8px', color: activeSlot === slot ? '#fff176' : '#aaa',
                    cursor: 'pointer', fontFamily: 'monospace', fontSize: '11px',
                    transition: 'all 0.15s',
                  }}
                >
                  {slot === 0 ? '⚔ Primary' : '🔄 Secondary'}
                </button>
              ))}
            </div>

            {/* Currently equipped preview */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
              {([0, 1] as const).map(slot => {
                const w = equippedWeapons[slot];
                return (
                  <div
                    key={slot}
                    onClick={() => setActiveSlot(slot)}
                    style={{
                      flex: 1, display: 'flex', alignItems: 'center', gap: '12px',
                      background: activeSlot === slot ? 'rgba(255,200,0,0.08)' : 'rgba(255,255,255,0.03)',
                      border: `1.5px solid ${activeSlot === slot ? '#fff176' : 'rgba(255,255,255,0.08)'}`,
                      borderRadius: '10px', padding: '10px 14px', cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    <WeaponPreview weapon={w} size={56} />
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#fff' }}>{w.name}</div>
                      <div style={{ fontSize: '9px', color: ELEM_COLOR[w.element || 'none'], marginTop: '2px' }}>
                        {w.element !== 'none' ? `✦ ${w.element}` : w.type} · DMG {w.damage}
                      </div>
                      <div style={{ fontSize: '9px', color: '#555', marginTop: '2px' }}>{w.description}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selection header */}
            <div style={{ fontSize: '9px', color: '#555', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '10px' }}>
              Select for Slot {activeSlot + 1} ↓
            </div>

            {/* Melee */}
            <div style={{ fontSize: '9px', color: '#888', marginBottom: '8px' }}>⚔ Melee</div>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
              {meleeWeapons.map(w => (
                <WeaponCard
                  key={w.id}
                  weapon={w}
                  selected={equippedWeapons[activeSlot].id === w.id}
                  onSelect={() => onWeaponSelect(activeSlot, w)}
                  badge={equippedWeapons[0].id === w.id && equippedWeapons[1].id === w.id ? undefined
                    : equippedWeapons[0].id === w.id ? 'Slot 1'
                    : equippedWeapons[1].id === w.id ? 'Slot 2'
                    : undefined}
                />
              ))}
            </div>

            {/* Ranged */}
            <div style={{ fontSize: '9px', color: '#888', marginBottom: '8px' }}>🔫 Ranged</div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {gunWeapons.map(w => (
                <WeaponCard
                  key={w.id}
                  weapon={w}
                  selected={equippedWeapons[activeSlot].id === w.id}
                  onSelect={() => onWeaponSelect(activeSlot, w)}
                  badge={equippedWeapons[0].id === w.id ? 'Slot 1'
                    : equippedWeapons[1].id === w.id ? 'Slot 2'
                    : undefined}
                />
              ))}
            </div>
          </div>

          {/* Camera Mode Selector */}
          <div style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '16px', padding: '20px',
          }}>
            <div style={{ fontSize: '10px', color: '#666', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '14px' }}>
              Starting Camera Mode
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <CameraCard
                label="First Person" key2="F1"
                desc="Immersive FPS view"
                icon="👁"
                active={defaultCamera === 'first-person'}
                onClick={() => setDefaultCamera('first-person')}
              />
              <CameraCard
                label="Third Person" key2="F2"
                desc="Follow camera"
                icon="🎥"
                active={defaultCamera === 'third-person'}
                onClick={() => setDefaultCamera('third-person')}
              />
              <CameraCard
                label="ARPG View" key2="F3"
                desc="Over-the-shoulder"
                icon="⚔"
                active={defaultCamera === 'arpg'}
                onClick={() => setDefaultCamera('arpg')}
              />
            </div>
            <div style={{ fontSize: '9px', color: '#555', marginTop: '10px' }}>
              Change any time in-game with F1 / F2 / F3
            </div>
          </div>
        </div>

        {/* RIGHT: Controls */}
        <div style={{
          background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px', padding: '20px',
          minWidth: '180px',
        }}>
          <div style={{ fontSize: '10px', color: '#666', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '14px' }}>
            Controls
          </div>

          {[
            { k: 'WASD', d: 'Move' },
            { k: 'Mouse', d: 'Aim' },
            { k: 'LMB', d: 'Attack / Shoot' },
            { k: 'RMB', d: 'Block / Parry' },
            { k: 'Shift', d: 'Dodge Roll' },
            { k: 'Space', d: 'Jump' },
            { k: 'Q', d: 'Swap Weapon' },
            { k: 'F1–F3', d: 'Camera Mode' },
            { k: '1–5', d: 'Abilities' },
            { k: 'T', d: 'Skill Tree' },
            { k: 'Esc', d: 'Pause' },
          ].map(({ k, d }) => (
            <div key={k} style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              marginBottom: '7px',
            }}>
              <div style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: '4px', padding: '2px 6px',
                fontSize: '9px', color: '#fff176',
                fontFamily: 'monospace', whiteSpace: 'nowrap',
                minWidth: '40px', textAlign: 'center',
              }}>
                {k}
              </div>
              <div style={{ fontSize: '10px', color: '#aaa', fontFamily: 'monospace' }}>{d}</div>
            </div>
          ))}

          {/* Wave info */}
          <div style={{
            marginTop: '16px', paddingTop: '14px',
            borderTop: '1px solid rgba(255,255,255,0.06)',
          }}>
            <div style={{ fontSize: '9px', color: '#666', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '1px' }}>Tips</div>
            <div style={{ fontSize: '9px', color: '#555', lineHeight: 1.6 }}>
              • Kill enemies to earn XP<br />
              • Level up → Skill Points<br />
              • Parry with RMB for full block<br />
              • Guns deal ranged damage<br />
              • Upgrade abilities in Skill Tree
            </div>
          </div>
        </div>
      </div>

      {/* Enter Dungeon */}
      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', marginTop: '28px' }}>
        <button
          onClick={assetsReady ? onStartGame : undefined}
          disabled={!assetsReady}
          style={{
            padding: '18px 80px',
            background: assetsReady
              ? 'linear-gradient(135deg, #ff6b35 0%, #cc3a00 100%)'
              : 'linear-gradient(135deg, #4a4a4a 0%, #2a2a2a 100%)',
            border: `2px solid ${assetsReady ? 'rgba(255,150,80,0.5)' : 'rgba(100,100,100,0.3)'}`,
            borderRadius: '12px',
            color: assetsReady ? '#fff' : '#666',
            fontSize: '20px', fontWeight: 'bold',
            fontFamily: 'monospace', letterSpacing: '4px',
            cursor: assetsReady ? 'pointer' : 'not-allowed',
            boxShadow: assetsReady
              ? '0 0 40px rgba(255,107,53,0.4), inset 0 1px 0 rgba(255,200,150,0.3)'
              : 'none',
            transition: 'all 0.15s',
            textTransform: 'uppercase',
          }}
          onMouseEnter={e => {
            if (!assetsReady) return;
            const el = e.currentTarget as HTMLElement;
            el.style.transform = 'scale(1.04)';
            el.style.boxShadow = '0 0 60px rgba(255,107,53,0.6), inset 0 1px 0 rgba(255,200,150,0.3)';
          }}
          onMouseLeave={e => {
            if (!assetsReady) return;
            const el = e.currentTarget as HTMLElement;
            el.style.transform = 'scale(1)';
            el.style.boxShadow = '0 0 40px rgba(255,107,53,0.4), inset 0 1px 0 rgba(255,200,150,0.3)';
          }}
        >
          {assetsReady ? '⚔ Enter the Nexus' : '⟳ Loading Models...'}
        </button>
        <div style={{ fontSize: '10px', color: '#444', marginTop: '10px', fontFamily: 'monospace' }}>
          Click canvas to lock mouse • Esc to pause
        </div>
      </div>
    </div>
  );
};
