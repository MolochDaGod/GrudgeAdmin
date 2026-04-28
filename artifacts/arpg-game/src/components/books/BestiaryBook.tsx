import { useState } from 'react';
import { BookOverlay } from './BookOverlay';
import { BESTIARY, BestiaryEntry } from '../../data/bestiary';

const THREAT_COLORS = ['#6ec96e', '#9ec96e', '#d4a040', '#d44040', '#a020a0'];

interface Props { onClose: () => void; }

export function BestiaryBook({ onClose }: Props) {
  const [selected, setSelected] = useState<BestiaryEntry>(BESTIARY[0]);

  const renderIndexPage = (page: number) => {
    const perPage = 12;
    const start = page * perPage;
    const slice = BESTIARY.slice(start, start + perPage);

    return (
      <>
        <div className="book-page left">
          <h1 className="book-h1">Bestiary</h1>
          <p className="book-text" style={{ textAlign: 'center', fontStyle: 'italic' }}>
            Compendium of the rift-touched — known threats catalogued by Survivor Network.
          </p>
          <div className="book-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginTop: 8 }}>
            {slice.map(e => (
              <div
                key={e.enemyKey}
                className={'book-thumb' + (selected.enemyKey === e.enemyKey ? ' selected' : '')}
                onClick={() => setSelected(e)}
                title={e.name}
              >
                <span style={{ fontSize: 30 }}>{e.emoji}</span>
                <span style={{
                  position: 'absolute', top: 2, right: 4,
                  fontSize: 9, color: THREAT_COLORS[e.threatLevel - 1], fontWeight: 700,
                }}>{'★'.repeat(e.threatLevel)}</span>
              </div>
            ))}
          </div>
          <div style={{ flex: 1 }} />
          <p className="book-text" style={{ fontSize: 9, opacity: 0.6, marginTop: 4 }}>
            Total entries: {BESTIARY.length} · Tap an icon to view the full entry on the right.
          </p>
        </div>

        <div className="book-page right">
          <h2 className="book-h1" style={{ fontSize: 18 }}>{selected.name}</h2>
          <div className="bestiary-portrait">
            {selected.portrait ? <img src={selected.portrait} alt={selected.name} /> : <span>{selected.emoji}</span>}
          </div>
          <p className="book-text" style={{ textAlign: 'center', fontSize: 10, opacity: 0.7, margin: '0 0 6px' }}>
            {selected.classification} · Threat&nbsp;
            <span style={{ color: THREAT_COLORS[selected.threatLevel - 1], fontWeight: 700 }}>
              {'★'.repeat(selected.threatLevel)}
            </span>
          </p>

          <div className="book-stat-row"><span>HP</span><b>{selected.hp}</b></div>
          <div className="book-stat-row"><span>Damage</span><b>{selected.damage}</b></div>
          <div className="book-stat-row"><span>Speed</span><b>{selected.speed} m/s</b></div>

          <h2 className="book-h2" style={{ marginTop: 6 }}>Weakness</h2>
          <div>{selected.weaknesses.map(w => <span key={w} className="weakness-tag">{w}</span>)}</div>

          <h2 className="book-h2" style={{ marginTop: 4 }}>Resists</h2>
          <div>{selected.resistances.map(r => <span key={r} className="resist-tag">{r}</span>)}</div>
        </div>
      </>
    );
  };

  const renderLorePage = () => (
    <>
      <div className="book-page left">
        <h2 className="book-h1" style={{ fontSize: 17 }}>{selected.name}</h2>
        <h2 className="book-h2">Lore</h2>
        <p className="book-text">{selected.lore}</p>
        <h2 className="book-h2" style={{ marginTop: 8 }}>Habitat</h2>
        <p className="book-text">{selected.habitat}</p>
      </div>
      <div className="book-page right">
        <h2 className="book-h2">Combat Tips</h2>
        <p className="book-text">{selected.tips}</p>

        <h2 className="book-h2" style={{ marginTop: 10 }}>Known Loot</h2>
        <ul style={{ margin: 0, padding: '0 0 0 18px' }}>
          {selected.loot.map(l => (
            <li key={l} className="book-text" style={{ margin: '2px 0' }}>{l}</li>
          ))}
        </ul>

        <div style={{ flex: 1 }} />
        <p className="book-text" style={{ fontSize: 9, opacity: 0.6, fontStyle: 'italic', textAlign: 'right' }}>
          — Survivor Field Notes
        </p>
      </div>
    </>
  );

  const pages = [
    { id: 'index-0', render: () => renderIndexPage(0) },
    { id: 'lore',    render: renderLorePage },
  ];

  return <BookOverlay kind="bestiary" pages={pages} onClose={onClose} />;
}
