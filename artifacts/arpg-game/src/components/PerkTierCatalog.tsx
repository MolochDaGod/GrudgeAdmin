import React from 'react';
import { STAT_META, STAT_MILESTONE_PERKS, GrudgeStats, DEFAULT_STATS } from '../game/CharacterConfig';

interface PerkTierCatalogProps {
  compact?: boolean;
  stats?: GrudgeStats;
}

const TIER_LABELS = ['TIER I', 'TIER II', 'TIER III', 'TIER IV', 'TIER V', 'TIER VI'];

function perkIconPath(statKey: string, tier: number): string {
  return `/icons/perks/stat-tiers/${statKey}-t${tier}.svg`;
}

export const PerkTierCatalog: React.FC<PerkTierCatalogProps> = ({ compact = false, stats = DEFAULT_STATS }) => {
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
      </div>

      <div style={{ overflowY: 'auto', maxHeight: compact ? 200 : 340 }}>
        {STAT_META.map(sm => {
          const statLevel = stats[sm.key];
          return (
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
                  const imgSrc = perkIconPath(sm.key, i + 1);
                  const tierNumber = i + 1;
                  const isUnlocked = statLevel >= tierNumber;
                  const isNextUnlock = statLevel === i;

                  return (
                    <div
                      key={tier}
                      title={perk ? `${perk.perkName}: ${perk.perkDesc}` : tier}
                      style={{
                        aspectRatio: '1',
                        borderRadius: 4,
                        border: isNextUnlock
                          ? `1.5px solid ${sm.color}cc`
                          : isUnlocked
                            ? `1px solid ${sm.color}66`
                            : `1px solid ${sm.color}22`,
                        background: isUnlocked
                          ? `linear-gradient(135deg, ${sm.color}18, ${sm.color}0c)`
                          : `linear-gradient(135deg, rgba(4,8,16,0.9), rgba(4,8,16,0.8))`,
                        display: 'flex', flexDirection: 'column',
                        alignItems: 'center', justifyContent: 'flex-start',
                        gap: 0, cursor: 'default',
                        position: 'relative', overflow: 'hidden',
                        boxShadow: isNextUnlock
                          ? `0 0 6px ${sm.color}44, inset 0 0 6px ${sm.color}18`
                          : 'none',
                      }}
                    >
                      <img
                        src={imgSrc}
                        alt={perk?.perkName ?? tier}
                        draggable={false}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                          const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                          if (fallback) fallback.style.display = 'flex';
                        }}
                        style={{
                          width: '100%',
                          height: compact ? 28 : 44,
                          objectFit: 'cover',
                          borderRadius: '3px 3px 0 0',
                          display: 'block',
                          filter: isUnlocked ? 'none' : 'grayscale(100%) brightness(0.3)',
                          transition: 'filter 0.2s',
                        }}
                      />
                      <span
                        style={{
                          display: 'none',
                          fontSize: compact ? 10 : 14,
                          position: 'absolute',
                          top: compact ? 2 : 6,
                          left: 0, right: 0,
                          justifyContent: 'center',
                          filter: isUnlocked ? 'none' : 'grayscale(100%) opacity(0.3)',
                        }}
                      >
                        {perk?.icon ?? '□'}
                      </span>

                      {!isUnlocked && (
                        <div style={{
                          position: 'absolute',
                          top: 0, left: 0, right: 0,
                          height: compact ? 28 : 44,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: 2,
                          pointerEvents: 'none',
                        }}>
                          <span style={{
                            fontSize: compact ? 9 : 12,
                            opacity: 0.55,
                            lineHeight: 1,
                          }}>🔒</span>
                        </div>
                      )}

                      <span style={{
                        fontSize: 6, fontWeight: 700,
                        color: isUnlocked ? `${sm.color}cc` : 'rgba(255,255,255,0.25)',
                        letterSpacing: '0.06em', textTransform: 'uppercase',
                        padding: '1px 0 2px',
                        position: 'relative', zIndex: 1,
                        flexShrink: 0,
                      }}>
                        {tier.replace('TIER ', 'T')}
                      </span>
                      {!compact && perk && (
                        <span style={{
                          fontSize: 7,
                          color: isUnlocked ? `${sm.color}99` : 'rgba(255,255,255,0.18)',
                          textAlign: 'center', lineHeight: 1.2,
                          maxWidth: '90%', overflow: 'hidden',
                          whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                          position: 'relative', zIndex: 1,
                          paddingBottom: 2,
                        }}>
                          {perk.perkName}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
