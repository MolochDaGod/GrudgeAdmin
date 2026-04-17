import React, { useState } from 'react';
import { WeaponStats, PlayerStats } from '../game/types';
import { WEAPONS } from '../game/constants';

interface MainPanelProps {
  onStartGame: () => void;
  onWeaponSelect: (slot: 0 | 1, weapon: WeaponStats) => void;
  equippedWeapons: [WeaponStats, WeaponStats];
  stats: PlayerStats;
}

const WEAPON_ELEM_COLORS: Record<string, string> = {
  fire: '#ff6b35',
  ice: '#4fc3f7',
  lightning: '#fff176',
  none: '#aaa',
};

const WeaponCard: React.FC<{
  weapon: WeaponStats;
  isSelected: boolean;
  onSelect: () => void;
  slot?: string;
}> = ({ weapon, isSelected, onSelect, slot }) => (
  <div
    onClick={onSelect}
    style={{
      background: isSelected ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)',
      border: `2px solid ${isSelected ? '#fff176' : 'rgba(255,255,255,0.12)'}`,
      borderRadius: '10px',
      padding: '12px',
      cursor: 'pointer',
      transition: 'all 0.15s',
      position: 'relative',
      minWidth: '120px',
    }}
  >
    {isSelected && slot && (
      <div style={{
        position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)',
        background: '#fff176',
        color: '#000',
        fontSize: '9px', fontWeight: 'bold', fontFamily: 'monospace',
        padding: '2px 8px', borderRadius: '4px',
        textTransform: 'uppercase',
      }}>{slot}</div>
    )}
    <div style={{ fontSize: '28px', textAlign: 'center' }}>{weapon.icon}</div>
    <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#fff', fontFamily: 'monospace', textAlign: 'center', marginTop: '6px' }}>
      {weapon.name}
    </div>
    <div style={{ fontSize: '10px', color: WEAPON_ELEM_COLORS[weapon.element || 'none'], fontFamily: 'monospace', textAlign: 'center', textTransform: 'capitalize' }}>
      {weapon.element !== 'none' ? `✦ ${weapon.element}` : '—'}
    </div>
    <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '9px', color: '#888', fontFamily: 'monospace' }}>DMG</div>
        <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#ff6b35', fontFamily: 'monospace' }}>{weapon.damage}</div>
      </div>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '9px', color: '#888', fontFamily: 'monospace' }}>SPD</div>
        <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#69f0ae', fontFamily: 'monospace' }}>{weapon.speed.toFixed(1)}</div>
      </div>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '9px', color: '#888', fontFamily: 'monospace' }}>RNG</div>
        <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#4fc3f7', fontFamily: 'monospace' }}>{weapon.range.toFixed(1)}</div>
      </div>
    </div>
  </div>
);

export const MainPanel: React.FC<MainPanelProps> = ({
  onStartGame, onWeaponSelect, equippedWeapons, stats
}) => {
  const [selectingSlot, setSelectingSlot] = useState<0 | 1>(0);

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'radial-gradient(ellipse at 50% 30%, #0d1b2a 0%, #050c14 100%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 300,
      fontFamily: 'monospace',
    }}>
      {/* Animated background lines */}
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', opacity: 0.08 }}>
        {Array.from({ length: 20 }).map((_, i) => (
          <div key={i} style={{
            position: 'absolute',
            left: `${i * 5}%`,
            top: 0, bottom: 0,
            width: '1px',
            background: 'linear-gradient(to bottom, transparent, #4fc3f7, transparent)',
          }} />
        ))}
      </div>

      {/* Title */}
      <div style={{ textAlign: 'center', marginBottom: '40px', position: 'relative' }}>
        <div style={{
          fontSize: '52px', fontWeight: '900',
          color: '#ff6b35',
          textShadow: '0 0 40px #ff6b3588, 0 0 80px #ff6b3522',
          letterSpacing: '6px',
          fontFamily: 'monospace',
        }}>
          DUNGEON BLADE
        </div>
        <div style={{
          fontSize: '14px', color: '#4fc3f7', letterSpacing: '4px', marginTop: '8px',
          textTransform: 'uppercase',
        }}>
          Action RPG
        </div>
        <div style={{
          position: 'absolute', bottom: '-10px', left: '50%', transform: 'translateX(-50%)',
          width: '200px', height: '2px',
          background: 'linear-gradient(to right, transparent, #ff6b35, transparent)',
        }} />
      </div>

      {/* Character info */}
      <div style={{
        display: 'flex', gap: '40px', alignItems: 'flex-start',
        marginBottom: '32px',
      }}>
        {/* Character model preview (stylized) */}
        <div style={{
          width: '140px', height: '200px',
          background: 'rgba(0,0,0,0.4)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: '4px',
          position: 'relative', overflow: 'hidden',
        }}>
          {/* Retro character silhouette */}
          <div style={{ fontSize: '80px', lineHeight: 1 }}>🧟</div>
          <div style={{ fontSize: '11px', color: '#4fc3f7' }}>Retro Survivor</div>
          <div style={{ fontSize: '10px', color: '#888' }}>Level {stats.level}</div>

          {/* Stats */}
          <div style={{
            position: 'absolute', bottom: '8px', left: '8px', right: '8px',
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px',
          }}>
            {[
              { label: 'STR', value: stats.strength, color: '#ff6b35' },
              { label: 'AGI', value: stats.agility, color: '#69f0ae' },
              { label: 'INT', value: stats.intelligence, color: '#4fc3f7' },
              { label: 'END', value: stats.endurance, color: '#fff176' },
            ].map(s => (
              <div key={s.label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '9px', color: '#666' }}>{s.label}</div>
                <div style={{ fontSize: '12px', fontWeight: 'bold', color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Weapon loadout */}
        <div>
          <div style={{ fontSize: '12px', color: '#aaa', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '2px' }}>
            Weapon Loadout
          </div>
          
          {/* Slot selector */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
            {([0, 1] as const).map(slot => (
              <button
                key={slot}
                onClick={() => setSelectingSlot(slot)}
                style={{
                  padding: '6px 16px',
                  background: selectingSlot === slot ? 'rgba(255,200,0,0.2)' : 'rgba(255,255,255,0.06)',
                  border: `1px solid ${selectingSlot === slot ? '#fff176' : 'rgba(255,255,255,0.15)'}`,
                  borderRadius: '6px', color: '#fff', cursor: 'pointer',
                  fontFamily: 'monospace', fontSize: '12px',
                }}
              >
                Slot {slot + 1} {slot === 0 ? '[Primary]' : '[Secondary]'}
              </button>
            ))}
          </div>

          {/* Currently equipped */}
          <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
            {([0, 1] as const).map(slot => (
              <WeaponCard
                key={slot}
                weapon={equippedWeapons[slot]}
                isSelected={true}
                onSelect={() => setSelectingSlot(slot)}
                slot={slot === 0 ? 'Primary (Q)' : 'Secondary (Q)'}
              />
            ))}
          </div>

          {/* Weapon selection grid */}
          <div style={{ fontSize: '11px', color: '#888', marginBottom: '8px' }}>
            Select for Slot {selectingSlot + 1}:
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', maxWidth: '500px' }}>
            {WEAPONS.map(weapon => (
              <WeaponCard
                key={weapon.id}
                weapon={weapon}
                isSelected={equippedWeapons[selectingSlot].id === weapon.id}
                onSelect={() => onWeaponSelect(selectingSlot, weapon)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Controls reminder */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px',
        marginBottom: '32px',
        background: 'rgba(0,0,0,0.3)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '10px', padding: '14px 24px',
        maxWidth: '500px',
      }}>
        {[
          ['WASD', 'Move'],
          ['Mouse', 'Aim'],
          ['LMB', 'Attack'],
          ['RMB', 'Block / Parry'],
          ['Shift', 'Roll'],
          ['Space', 'Jump'],
          ['Q', 'Swap Weapon'],
          ['V', 'Camera Mode'],
          ['1-5', 'Abilities'],
          ['T', 'Skill Tree'],
          ['Esc', 'Pause'],
          ['', ''],
        ].map(([key, desc], i) => (
          <div key={i} style={{ fontSize: '11px', color: '#aaa', textAlign: 'center' }}>
            {key && (
              <>
                <span style={{ color: '#fff176', fontWeight: 'bold' }}>{key}</span>
                <span style={{ color: '#666' }}> {desc}</span>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Camera modes */}
      <div style={{
        display: 'flex', gap: '16px', marginBottom: '32px',
      }}>
        {['First Person', 'Third Person', 'ARPG View'].map(mode => (
          <div key={mode} style={{
            padding: '6px 14px',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: '6px',
            fontSize: '11px', color: '#aaa', fontFamily: 'monospace',
          }}>
            {mode}
          </div>
        ))}
      </div>

      {/* Start button */}
      <button
        onClick={onStartGame}
        style={{
          padding: '16px 60px',
          background: 'linear-gradient(135deg, #ff6b35, #cc4400)',
          border: 'none',
          borderRadius: '10px',
          color: '#fff',
          fontSize: '18px', fontWeight: 'bold',
          fontFamily: 'monospace', letterSpacing: '3px',
          cursor: 'pointer',
          boxShadow: '0 0 30px #ff6b3566',
          transition: 'all 0.15s',
          textTransform: 'uppercase',
        }}
        onMouseEnter={e => {
          (e.currentTarget as HTMLElement).style.transform = 'scale(1.04)';
          (e.currentTarget as HTMLElement).style.boxShadow = '0 0 50px #ff6b3599';
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLElement).style.transform = 'scale(1)';
          (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px #ff6b3566';
        }}
      >
        ⚔ Enter Dungeon
      </button>

      <div style={{ fontSize: '11px', color: '#555', marginTop: '16px', fontFamily: 'monospace' }}>
        Click canvas to lock mouse for camera control
      </div>
    </div>
  );
};
