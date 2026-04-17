import React from 'react';
import { GameState, PlayerStats } from '../game/types';

interface PauseMenuProps {
  gameState: GameState;
  stats: PlayerStats;
  onResume: () => void;
  onRestart: () => void;
  onOpenSkillTree: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  gameState, stats, onResume, onRestart, onOpenSkillTree
}) => {
  const isDead = stats.health <= 0;

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(0,0,0,0.82)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 200,
      fontFamily: 'monospace',
    }}>
      <div style={{
        background: 'rgba(0,0,0,0.8)',
        border: '1px solid rgba(255,255,255,0.15)',
        borderRadius: '16px',
        padding: '40px 60px',
        textAlign: 'center',
        minWidth: '340px',
      }}>
        {isDead ? (
          <>
            <div style={{ fontSize: '42px', marginBottom: '8px' }}>💀</div>
            <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#ff4444', letterSpacing: '3px' }}>
              FALLEN
            </div>
            <div style={{ fontSize: '12px', color: '#888', marginTop: '8px' }}>
              You were defeated in battle
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#fff176', letterSpacing: '3px' }}>
              PAUSED
            </div>
          </>
        )}

        {/* Stats summary */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px',
          marginTop: '24px', marginBottom: '28px',
          padding: '14px',
          background: 'rgba(255,255,255,0.04)',
          borderRadius: '10px',
        }}>
          {[
            { label: 'Wave', value: gameState.wave, color: '#ff6b35' },
            { label: 'Score', value: gameState.score, color: '#fff176' },
            { label: 'Kills', value: gameState.killCount, color: '#69f0ae' },
            { label: 'Level', value: stats.level, color: '#4fc3f7' },
          ].map(item => (
            <div key={item.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '10px', color: '#666', textTransform: 'uppercase' }}>{item.label}</div>
              <div style={{ fontSize: '20px', fontWeight: 'bold', color: item.color }}>{item.value}</div>
            </div>
          ))}
        </div>

        {/* Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!isDead && (
            <button
              onClick={onResume}
              style={{
                padding: '12px 24px',
                background: 'linear-gradient(135deg, #ff6b35, #cc4400)',
                border: 'none', borderRadius: '8px',
                color: '#fff', fontSize: '14px', fontWeight: 'bold',
                fontFamily: 'monospace', letterSpacing: '2px',
                cursor: 'pointer',
                boxShadow: '0 0 20px #ff6b3544',
              }}
            >
              ▶ Resume [Esc]
            </button>
          )}
          {!isDead && (
            <button
              onClick={onOpenSkillTree}
              style={{
                padding: '12px 24px',
                background: 'rgba(206,147,216,0.15)',
                border: '1px solid rgba(206,147,216,0.4)',
                borderRadius: '8px',
                color: '#ce93d8', fontSize: '13px',
                fontFamily: 'monospace', cursor: 'pointer',
              }}
            >
              ✨ Skill Tree [T]
            </button>
          )}
          <button
            onClick={onRestart}
            style={{
              padding: '12px 24px',
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: '8px',
              color: '#fff', fontSize: '13px',
              fontFamily: 'monospace', cursor: 'pointer',
            }}
          >
            ↺ {isDead ? 'Try Again' : 'Restart'}
          </button>
        </div>
      </div>
    </div>
  );
};
