import React, { useState, useCallback, useEffect, useRef } from 'react';
import { STAT_META, STAT_MILESTONE_PERKS, GrudgeStats, DEFAULT_STATS, MilestonePerk, StatMeta } from '../game/CharacterConfig';

interface PerkTierCatalogProps {
  compact?: boolean;
  stats?: GrudgeStats;
}

const TIER_LABELS = ['TIER I', 'TIER II', 'TIER III', 'TIER IV', 'TIER V', 'TIER VI'];

function perkIconPath(statKey: string, tier: number): string {
  return `/icons/perks/stat-tiers/${statKey}-t${tier}.svg`;
}

interface HoveredPerk {
  perk: MilestonePerk;
  sm: StatMeta;
  tierIndex: number;
  isUnlocked: boolean;
  x: number;
  y: number;
  imgSrc: string;
}

interface PerkHoverCardProps {
  hovered: HoveredPerk;
}

const PerkHoverCard: React.FC<PerkHoverCardProps> = ({ hovered }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: hovered.x + 16, top: hovered.y - 8 });

  useEffect(() => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const vpW = window.innerWidth;
    const vpH = window.innerHeight;
    let left = hovered.x + 16;
    let top = hovered.y - 8;
    if (left + rect.width > vpW - 8) left = hovered.x - rect.width - 12;
    if (top + rect.height > vpH - 8) top = vpH - rect.height - 8;
    if (top < 8) top = 8;
    if (left < 8) left = 8;
    setPos({ left, top });
  }, [hovered.x, hovered.y]);

  const { perk, sm, tierIndex, isUnlocked, imgSrc } = hovered;
  const tierLabel = TIER_LABELS[tierIndex];
  const requirementLevel = tierIndex + 1;

  return (
    <div
      ref={cardRef}
      style={{
        position: 'fixed',
        left: pos.left,
        top: pos.top,
        zIndex: 9999,
        width: 220,
        background: 'linear-gradient(145deg, rgba(4,10,20,0.97) 0%, rgba(8,16,32,0.97) 100%)',
        border: `1px solid ${sm.color}55`,
        borderRadius: 8,
        boxShadow: `0 8px 32px rgba(0,0,0,0.7), 0 0 16px ${sm.color}22, inset 0 1px 0 ${sm.color}20`,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <div style={{
        height: 4,
        background: `linear-gradient(90deg, ${sm.color}cc, ${sm.color}33)`,
      }} />

      <div style={{ padding: '10px 12px 12px' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 10 }}>
          <div style={{
            width: 88,
            height: 88,
            flexShrink: 0,
            borderRadius: 6,
            border: `1px solid ${sm.color}44`,
            background: isUnlocked
              ? `linear-gradient(135deg, ${sm.color}22, ${sm.color}0c)`
              : 'rgba(4,8,16,0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            position: 'relative',
          }}>
            <img
              src={imgSrc}
              alt={perk.perkName}
              draggable={false}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
                const fb = e.currentTarget.nextElementSibling as HTMLElement | null;
                if (fb) fb.style.display = 'flex';
              }}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: isUnlocked ? 'none' : 'grayscale(100%) brightness(0.35)',
              }}
            />
            <span style={{
              display: 'none',
              fontSize: 28,
              position: 'absolute',
              inset: 0,
              alignItems: 'center',
              justifyContent: 'center',
              filter: isUnlocked ? 'none' : 'grayscale(100%) opacity(0.4)',
            }}>
              {perk.icon}
            </span>
            {!isUnlocked && (
              <div style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                background: 'rgba(0,0,0,0.3)',
              }}>
                🔒
              </div>
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontSize: 11,
              fontWeight: 800,
              color: isUnlocked ? '#e8d8b0' : 'rgba(255,255,255,0.4)',
              lineHeight: 1.3,
              marginBottom: 4,
              wordBreak: 'break-word',
            }}>
              {perk.perkName}
            </div>
            <div style={{
              fontSize: 9,
              fontWeight: 700,
              color: sm.color,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              marginBottom: 2,
            }}>
              {tierLabel}
            </div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 9,
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: 3,
              background: isUnlocked ? `${sm.color}22` : 'rgba(255,255,255,0.06)',
              border: `1px solid ${isUnlocked ? sm.color + '44' : 'rgba(255,255,255,0.1)'}`,
              color: isUnlocked ? sm.color : 'rgba(255,255,255,0.3)',
            }}>
              <span style={{ opacity: 0.8 }}>Requires</span>
              <span style={{ fontWeight: 800 }}>{sm.abbr} {requirementLevel}</span>
              {isUnlocked && <span>✓</span>}
            </div>
          </div>
        </div>

        <div style={{
          fontSize: 10,
          color: isUnlocked ? 'rgba(220,200,170,0.85)' : 'rgba(255,255,255,0.28)',
          lineHeight: 1.55,
          borderTop: `1px solid ${sm.color}1a`,
          paddingTop: 8,
        }}>
          {perk.perkDesc}
        </div>
      </div>
    </div>
  );
};

export const PerkTierCatalog: React.FC<PerkTierCatalogProps> = ({ compact = false, stats = DEFAULT_STATS }) => {
  const [hoveredPerk, setHoveredPerk] = useState<HoveredPerk | null>(null);

  const handleMouseEnter = useCallback((
    e: React.MouseEvent,
    perk: MilestonePerk,
    sm: StatMeta,
    tierIndex: number,
    isUnlocked: boolean,
    imgSrc: string,
  ) => {
    setHoveredPerk({
      perk, sm, tierIndex, isUnlocked, imgSrc,
      x: e.clientX,
      y: e.clientY,
    });
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    setHoveredPerk(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setHoveredPerk(null);
  }, []);

  return (
    <>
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
                        onMouseEnter={perk ? (e) => handleMouseEnter(e, perk, sm, i, isUnlocked, imgSrc) : undefined}
                        onMouseMove={perk ? handleMouseMove : undefined}
                        onMouseLeave={perk ? handleMouseLeave : undefined}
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

      {hoveredPerk && <PerkHoverCard hovered={hoveredPerk} />}
    </>
  );
};
