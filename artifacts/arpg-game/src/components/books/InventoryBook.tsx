import { useState } from 'react';
import { BookOverlay } from './BookOverlay';
import { MiniMap, MapMarker } from './MiniMap';
import type { InventoryItem, ItemStats, EquipSlot, ItemDef } from '../../game/Items';
import type { EquippedSet } from '../../game/Inventory';

interface Props {
  onClose: () => void;
  bag: InventoryItem[];
  equipped: EquippedSet;
  totalStats: ItemStats;
  bagCap: number;
  player: { x: number; z: number; yaw: number };
  mapMarkers: MapMarker[];
  getDef: (item: InventoryItem | undefined) => ItemDef | null;
  onEquip: (uid: string) => void;
  onUnequip: (slot: EquipSlot) => void;
  onDrop: (uid: string) => void;
}

const EQUIP_SLOTS: { slot: EquipSlot; label: string; icon: string }[] = [
  { slot: 'mainhand', label: 'Main Hand', icon: '⚔' },
  { slot: 'offhand',  label: 'Off Hand',  icon: '🛡' },
  { slot: 'helm',     label: 'Helm',      icon: '🪖' },
  { slot: 'chest',    label: 'Chest',     icon: '🦺' },
  { slot: 'legs',     label: 'Legs',      icon: '👖' },
  { slot: 'boots',    label: 'Boots',     icon: '🥾' },
  { slot: 'amulet',   label: 'Amulet',    icon: '📿' },
  { slot: 'ring',     label: 'Ring',      icon: '💍' },
];

export function InventoryBook(props: Props) {
  const { onClose, bag, equipped, totalStats, bagCap, player, mapMarkers, getDef, onEquip, onUnequip, onDrop } = props;
  const [selected, setSelected] = useState<InventoryItem | null>(bag[0] ?? null);

  // ── Page 1: Character + Equipment ─────────────────────────────────────────
  const renderEquipPage = () => (
    <>
      <div className="book-page left">
        <h1 className="book-h1">Survivor</h1>
        <div className="bestiary-portrait" style={{ aspectRatio: '3/4' }}>
          <span style={{ fontSize: 80 }}>🧍</span>
        </div>

        <h2 className="book-h2" style={{ marginTop: 6 }}>Stats</h2>
        {Object.entries(totalStats)
          .filter(([, v]) => Math.abs(v as number) > 0.01)
          .slice(0, 8)
          .map(([k, v]) => (
            <div key={k} className="book-stat-row">
              <span style={{ textTransform: 'capitalize' }}>{k.replace(/([A-Z])/g, ' $1').toLowerCase()}</span>
              <b>{(v as number).toFixed((v as number) < 1 ? 2 : 0)}</b>
            </div>
          ))}
        {Object.values(totalStats).every(v => Math.abs(v as number) < 0.01) && (
          <p className="book-text" style={{ opacity: 0.6 }}>No equipped bonuses yet.</p>
        )}
      </div>

      <div className="book-page right">
        <h1 className="book-h1">Equipment</h1>
        <div className="book-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginTop: 4 }}>
          {EQUIP_SLOTS.map(({ slot, label, icon }) => {
            const item = equipped[slot];
            const def = getDef(item);
            return (
              <div
                key={slot}
                className={'book-thumb' + (item ? ' selected' : '')}
                style={{ aspectRatio: '3/1', flexDirection: 'row', justifyContent: 'flex-start', padding: '0 6px', gap: 6 }}
                onClick={() => item && onUnequip(slot)}
                title={def ? `${def.name} (click to unequip)` : `Empty ${label} slot`}
              >
                <span style={{ fontSize: 22 }}>{icon}</span>
                <div style={{ textAlign: 'left', overflow: 'hidden' }}>
                  <div style={{ fontSize: 9, color: '#8a6a3a', textTransform: 'uppercase', letterSpacing: 1 }}>{label}</div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: def ? '#3a1f10' : '#aa9a6a' }}>
                    {def ? def.name : '— empty —'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );

  // ── Page 2: Inventory bag ─────────────────────────────────────────────────
  const renderBagPage = () => (
    <>
      <div className="book-page left">
        <h1 className="book-h1">Pack</h1>
        <p className="book-text" style={{ textAlign: 'center', fontSize: 10, opacity: 0.7 }}>
          {bag.length} / {bagCap} items
        </p>
        <div className="book-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)', marginTop: 4 }}>
          {Array.from({ length: bagCap }, (_, i) => bag[i]).map((item, i) => {
            const def = getDef(item);
            return (
              <div
                key={i}
                className={'book-thumb' + (selected?.uid === item?.uid ? ' selected' : '')}
                onClick={() => item && setSelected(item)}
                title={def?.name ?? 'Empty'}
              >
                {def ? (
                  <span style={{ fontSize: 18 }}>{def.icon ?? '📦'}</span>
                ) : (
                  <span style={{ opacity: 0.2 }}>·</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="book-page right">
        <h1 className="book-h1">Item Detail</h1>
        {selected ? (() => {
          const def = getDef(selected);
          if (!def) return <p className="book-text">Item data missing.</p>;
          return (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: 36 }}>{def.icon ?? '📦'}</span>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#6b2c0a' }}>{def.name}</div>
                  <div style={{ fontSize: 10, color: '#8a6a3a', textTransform: 'uppercase' }}>
                    {def.rarity ?? 'common'} · {def.slot ?? 'misc'}
                  </div>
                </div>
              </div>
              {def.description && <p className="book-text" style={{ fontStyle: 'italic' }}>{def.description}</p>}

              {def.stats && Object.keys(def.stats).length > 0 && (
                <>
                  <h2 className="book-h2" style={{ marginTop: 6 }}>Bonuses</h2>
                  {Object.entries(def.stats).map(([k, v]) => (
                    <div key={k} className="book-stat-row">
                      <span style={{ textTransform: 'capitalize' }}>{k.replace(/([A-Z])/g, ' $1').toLowerCase()}</span>
                      <b>{(v as number) >= 0 ? '+' : ''}{v as number}</b>
                    </div>
                  ))}
                </>
              )}

              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                {def.slot && (
                  <button className="page-turn" style={{ position: 'static', width: 'auto', height: 'auto', padding: '4px 10px', borderRadius: 4, fontSize: 10 }}
                    onClick={() => onEquip(selected.uid)}>Equip</button>
                )}
                <button className="page-turn" style={{ position: 'static', width: 'auto', height: 'auto', padding: '4px 10px', borderRadius: 4, fontSize: 10, background: 'rgba(212,80,80,0.2)' }}
                  onClick={() => { onDrop(selected.uid); setSelected(null); }}>Drop</button>
              </div>
            </>
          );
        })() : (
          <p className="book-text" style={{ opacity: 0.6 }}>Select an item from the pack to inspect.</p>
        )}
      </div>
    </>
  );

  // ── Page 3: Map ───────────────────────────────────────────────────────────
  const renderMapPage = () => (
    <>
      <div className="book-page left">
        <h1 className="book-h1">Region Map</h1>
        <MiniMap player={player} markers={mapMarkers} />
      </div>
      <div className="book-page right">
        <h1 className="book-h1">Notes</h1>
        <p className="book-text">
          Hover any marker on the map to see what lies there. Use the slider to expand or focus your view.
        </p>
        <h2 className="book-h2" style={{ marginTop: 6 }}>Visible</h2>
        <div className="book-stat-row"><span>Hostiles</span><b>{mapMarkers.filter(m => m.kind === 'enemy').length}</b></div>
        <div className="book-stat-row"><span>Resources</span><b>{mapMarkers.filter(m => m.kind === 'resource').length}</b></div>
        <div className="book-stat-row"><span>Settlements</span><b>{mapMarkers.filter(m => m.kind === 'town').length}</b></div>
        <div className="book-stat-row"><span>Traders</span><b>{mapMarkers.filter(m => m.kind === 'trader').length}</b></div>
        <div className="book-stat-row"><span>Dungeons</span><b>{mapMarkers.filter(m => m.kind === 'dungeon').length}</b></div>

        <p className="book-text" style={{ marginTop: 10, fontSize: 10, fontStyle: 'italic', opacity: 0.7 }}>
          Heading: {Math.round((player.yaw * 180) / Math.PI)}°
        </p>
      </div>
    </>
  );

  const pages = [
    { id: 'equip', render: renderEquipPage },
    { id: 'bag',   render: renderBagPage },
    { id: 'map',   render: renderMapPage },
  ];

  return <BookOverlay kind="adventure" pages={pages} onClose={onClose} />;
}
