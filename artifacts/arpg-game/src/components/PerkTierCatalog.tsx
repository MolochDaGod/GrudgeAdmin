import React from 'react';
import { STAT_META, STAT_MILESTONE_PERKS } from '../game/CharacterConfig';

interface PerkTierCatalogProps {
  compact?: boolean;
}

const TIER_LABELS = ['TIER I', 'TIER II', 'TIER III', 'TIER IV', 'TIER V', 'TIER VI'];

export const PerkTierCatalog: React.FC<PerkTierCatalogProps> = ({ compact = false }) => {
  return (
    <div style={{
      background: 'rgba(4,8,16,0.92)',
      border: '1px solid rgba(180,130,60,0.18)',
      borderRadius: 8,
      overflow: 'hidden',
    }}>
      <div style={{
        padding: '8px 12px',
        borderBottom: '1px solid rgba(180,130,60,0.15)',
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span style={{ fontSize: 12 }}>🖼️</span>
        <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#c87820' }}>
          Perk Tier Catalog
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 9, color: '#334455', letterSpacing: '0.1em' }}>
          ARTWORK PENDING
        </span>
      </div>

      <div style={{ overflowY: 'auto', maxHeight: compact ? 200 : 340 }}>
        {STAT_META.map(sm => (
          <div key={sm.key} style={{
            padding: '8px 12px',
            borderBottom: '1px solid rgba(255,255,255,0.04)',
          }}>
            <div style={{
              fontSize: 9, fontWeight: 700, color: sm.color,
              letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 6,
            }}>
              {sm.abbr} — {sm.label}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
              {TIER_LABELS.map((tier, i) => {
                const perk = STAT_MILESTONE_PERKS[sm.key][i];
                return (
                  <div
                    key={tier}
                    title={perk ? `${perk.perkName}: ${perk.perkDesc}` : tier}
                    style={{
                      aspectRatio: '1',
                      borderRadius: 4,
                      border: `1px solid ${sm.color}33`,
                      background: `linear-gradient(135deg, ${sm.color}08, ${sm.color}04)`,
                      display: 'flex', flexDirection: 'column',
                      alignItems: 'center', justifyContent: 'center',
                      gap: 2, cursor: 'default',
                      position: 'relative', overflow: 'hidden',
                    }}
                  >
                    <div style={{
                      position: 'absolute', inset: 0,
                      background: `radial-gradient(circle at 50% 50%, ${sm.color}0a 0%, transparent 70%)`,
                    }} />
                    <span style={{ fontSize: compact ? 10 : 14, position: 'relative', zIndex: 1 }}>
                      {perk?.icon ?? '□'}
                    </span>
                    <span style={{
                      fontSize: 6, fontWeight: 700, color: `${sm.color}88`,
                      letterSpacing: '0.06em', textTransform: 'uppercase',
                      position: 'relative', zIndex: 1,
                    }}>
                      {tier.replace('TIER ', 'T')}
                    </span>
                    {!compact && perk && (
                      <span style={{
                        fontSize: 7, color: `${sm.color}66`,
                        textAlign: 'center', lineHeight: 1.2,
                        maxWidth: '90%', overflow: 'hidden',
                        whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                        position: 'relative', zIndex: 1,
                      }}>
                        {perk.perkName}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
