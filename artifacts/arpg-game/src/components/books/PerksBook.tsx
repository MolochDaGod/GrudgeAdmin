import { useState } from 'react';
import { BookOverlay } from './BookOverlay';
import { HERO_PERKS, WARRIOR_PERKS, SMARTS_PERKS, MAKER_PERKS, type Perk, type StatTrack } from '../../game/progression/PerkSystem';

interface Props {
  onClose: () => void;
  /** Points already invested per track */
  spentByTrack: Record<StatTrack, number>;
  /** Currently unlocked perk ids */
  unlocked: Set<string>;
  /** Available skill points the player can still spend */
  availablePoints: number;
  /** Try to unlock a perk; returns true if successful */
  onUnlock: (perkId: string, track: StatTrack) => boolean;
  /** Player's base stats summary */
  playerStats: {
    level:    number;
    maxHp:    number;
    maxMana:  number;
    strength: number;
    agility:  number;
    intellect: number;
  };
}

const TRACK_LABELS: Record<StatTrack, { name: string; color: string; icon: string }> = {
  hero:    { name: 'Hero',    color: '#d44040', icon: '❤' },
  warrior: { name: 'Warrior', color: '#c5a059', icon: '⚔' },
  smarts:  { name: 'Smarts',  color: '#5a9ad8', icon: '✦' },
  maker:   { name: 'Maker',   color: '#6ec96e', icon: '🔨' },
};

const ALL_TRACKS: Record<StatTrack, Perk[]> = {
  hero:    HERO_PERKS,
  warrior: WARRIOR_PERKS,
  smarts:  SMARTS_PERKS,
  maker:   MAKER_PERKS,
};

export function PerksBook({ onClose, spentByTrack, unlocked, availablePoints, onUnlock, playerStats }: Props) {
  const [activeTrack, setActiveTrack] = useState<StatTrack>('hero');
  const [selected, setSelected] = useState<Perk | null>(null);

  const trackPerks = ALL_TRACKS[activeTrack];
  const tiers = [1, 2, 3, 4, 5] as const;

  const canUnlock = (perk: Perk) => {
    if (unlocked.has(perk.id)) return false;
    if (availablePoints <= 0)  return false;
    return perk.requires.every(r => (spentByTrack[r.track] ?? 0) >= r.points);
  };

  const renderTrackPage = () => (
    <>
      {/* LEFT — character stats summary */}
      <div className="book-page left">
        <h1 className="book-h1">Perks</h1>
        <p className="book-text" style={{ textAlign: 'center', fontSize: 10, opacity: 0.7 }}>
          Available points: <b style={{ color: '#6b2c0a' }}>{availablePoints}</b>
        </p>

        <h2 className="book-h2" style={{ marginTop: 8 }}>Attributes</h2>
        <div className="book-stat-row"><span>Level</span><b>{playerStats.level}</b></div>
        <div className="book-stat-row"><span>Max HP</span><b>{playerStats.maxHp}</b></div>
        <div className="book-stat-row"><span>Max Mana</span><b>{playerStats.maxMana}</b></div>
        <div className="book-stat-row"><span>Strength</span><b>{playerStats.strength}</b></div>
        <div className="book-stat-row"><span>Agility</span><b>{playerStats.agility}</b></div>
        <div className="book-stat-row"><span>Intellect</span><b>{playerStats.intellect}</b></div>

        <h2 className="book-h2" style={{ marginTop: 10 }}>Track Investment</h2>
        {(['hero', 'warrior', 'smarts', 'maker'] as StatTrack[]).map(t => (
          <div key={t} className="book-stat-row">
            <span style={{ color: TRACK_LABELS[t].color }}>
              {TRACK_LABELS[t].icon} {TRACK_LABELS[t].name}
            </span>
            <b>{spentByTrack[t] ?? 0} pts</b>
          </div>
        ))}

        {selected && (
          <>
            <h2 className="book-h2" style={{ marginTop: 10 }}>{selected.name}</h2>
            <p className="book-text" style={{ fontSize: 10 }}>{selected.description}</p>
            <p className="book-text" style={{ fontSize: 9, opacity: 0.6, marginTop: 4 }}>
              Tier {selected.tier} · Requires{' '}
              {selected.requires.map((r, i) => (
                <span key={i}>{i > 0 && ', '}{r.points} {TRACK_LABELS[r.track].name}</span>
              ))}
            </p>
            {canUnlock(selected) && (
              <button
                className="page-turn"
                style={{ position: 'static', width: '100%', height: 'auto', padding: '6px 0', borderRadius: 4, fontSize: 11, marginTop: 6 }}
                onClick={() => { onUnlock(selected.id, activeTrack); }}
              >
                Unlock
              </button>
            )}
            {unlocked.has(selected.id) && (
              <p className="book-text" style={{ textAlign: 'center', color: '#6ec96e', fontWeight: 700, marginTop: 6 }}>
                ✓ UNLOCKED
              </p>
            )}
          </>
        )}
      </div>

      {/* RIGHT — perk tree by tier */}
      <div className="book-page right">
        <div className="perk-track-tabs">
          {(['hero', 'warrior', 'smarts', 'maker'] as StatTrack[]).map(t => (
            <button
              key={t}
              className={'perk-track-tab' + (activeTrack === t ? ' active' : '')}
              style={activeTrack === t ? { color: TRACK_LABELS[t].color, borderColor: TRACK_LABELS[t].color } : undefined}
              onClick={() => setActiveTrack(t)}
            >
              {TRACK_LABELS[t].icon} {TRACK_LABELS[t].name}
            </button>
          ))}
        </div>

        {tiers.map(tier => {
          const tierPerks = trackPerks.filter(p => p.tier === tier);
          if (tierPerks.length === 0) return null;
          return (
            <div key={tier} className="perk-tier-row">
              <div className="perk-tier-label">Tier {tier}</div>
              <div className="book-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
                {tierPerks.map(p => {
                  const isUnlocked  = unlocked.has(p.id);
                  const isAvailable = canUnlock(p);
                  return (
                    <div
                      key={p.id}
                      className={'book-thumb' + (selected?.id === p.id ? ' selected' : '')}
                      style={{
                        opacity: isUnlocked ? 1 : isAvailable ? 0.95 : 0.45,
                        borderColor: isUnlocked ? '#6ec96e' : isAvailable ? '#c5a059' : undefined,
                      }}
                      onClick={() => setSelected(p)}
                      title={p.name}
                    >
                      <img src={p.icon} alt={p.name} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      {isUnlocked && (
                        <span style={{ position: 'absolute', bottom: 0, right: 2, color: '#6ec96e', fontWeight: 700, fontSize: 12 }}>✓</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );

  return <BookOverlay kind="magic" pages={[{ id: 'tree', render: renderTrackPage }]} onClose={onClose} />;
}
