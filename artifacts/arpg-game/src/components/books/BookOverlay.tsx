import { useEffect, useRef, useState } from 'react';
import { useSpriteSheet } from './useSpriteSheet';
import './books.css';

/**
 * BookOverlay — full-screen modal that animates a Craftpix book opening,
 * shows page content, animates page turns on demand, and animates closing
 * on dismiss.
 *
 * Lifecycle:
 *   OPENING  → plays open_book.png (12 frames, 4×3)
 *   READING  → renders pageContent (fade-in via pages_appear)
 *   TURNING  → plays turn_left/turn_right.png (16 frames, 4×4)
 *   CLOSING  → plays close_book.png (12 frames, 4×3)  → calls onClose
 */

export type BookKind = 'bestiary' | 'adventure' | 'magic';

interface PageDef {
  id: string;
  /** Optional badge for spine bookmark sidebar */
  badge?: { color: string; label: string };
  render: () => React.ReactNode;
}

interface BookOverlayProps {
  kind: BookKind;
  pages: PageDef[];
  onClose: () => void;
  /** Optional initial page index */
  initialPage?: number;
}

const ASSET_BASE: Record<BookKind, string> = {
  bestiary:  '/books/bestiary',
  adventure: '/books/adventure',
  magic:     '/books/magic',
};

// Display size — the 272×272 frame scaled to a comfortable reading size.
const SCALE = 2.4;
const FRAME = 272;
const W = FRAME * SCALE;          // 652.8
const H = FRAME * SCALE;          // 652.8

type Phase = 'OPENING' | 'READING' | 'TURNING_LEFT' | 'TURNING_RIGHT' | 'CLOSING';

export function BookOverlay({ kind, pages, onClose, initialPage = 0 }: BookOverlayProps) {
  const base = ASSET_BASE[kind];
  const [phase, setPhase] = useState<Phase>('OPENING');
  const [pageIndex, setPageIndex] = useState(initialPage);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Open animation: 12 frames @ 30 fps = ~400 ms
  const open = useSpriteSheet({
    url: `${base}/open_book.png`,
    cols: 4, rows: 3, totalFrames: 12, fps: 30,
    playing: phase === 'OPENING',
    displayWidth: W, displayHeight: H,
    onComplete: () => setPhase('READING'),
  });

  // Close animation: 12 frames @ 30 fps
  const close = useSpriteSheet({
    url: `${base}/close_book.png`,
    cols: 4, rows: 3, totalFrames: 12, fps: 30,
    playing: phase === 'CLOSING',
    displayWidth: W, displayHeight: H,
    onComplete: () => onCloseRef.current(),
  });

  // Turn left & right (16 frames @ 32 fps = ~500 ms)
  const turnLeft = useSpriteSheet({
    url: `${base}/turn_left.png`,
    cols: 4, rows: 4, totalFrames: 16, fps: 32,
    playing: phase === 'TURNING_LEFT',
    displayWidth: W, displayHeight: H,
    onComplete: () => setPhase('READING'),
  });

  const turnRight = useSpriteSheet({
    url: `${base}/turn_right.png`,
    cols: 4, rows: 4, totalFrames: 16, fps: 32,
    playing: phase === 'TURNING_RIGHT',
    displayWidth: W, displayHeight: H,
    onComplete: () => setPhase('READING'),
  });

  // Open frame — also serves as the static "fully open" backdrop while reading,
  // by holding on its last frame.
  const openStatic = useSpriteSheet({
    url: `${base}/open_book.png`,
    cols: 4, rows: 3, totalFrames: 12, fps: 30,
    playing: false,
    displayWidth: W, displayHeight: H,
  });
  // Force the static layer to the last frame
  const lastFrameStyle = {
    ...openStatic.style,
    backgroundPosition: `-${(11 % 4) * W}px -${Math.floor(11 / 4) * H}px`,
  };

  // ── Esc to close ──────────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase === 'READING') {
        setPhase('CLOSING');
      } else if (e.key === 'ArrowRight' && phase === 'READING' && pageIndex < pages.length - 1) {
        setPageIndex(p => p + 1);
        setPhase('TURNING_RIGHT');
      } else if (e.key === 'ArrowLeft' && phase === 'READING' && pageIndex > 0) {
        setPageIndex(p => p - 1);
        setPhase('TURNING_LEFT');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [phase, pageIndex, pages.length]);

  const handleClose = () => {
    if (phase === 'READING') setPhase('CLOSING');
  };

  const goPrev = () => {
    if (phase === 'READING' && pageIndex > 0) {
      setPageIndex(pageIndex - 1);
      setPhase('TURNING_LEFT');
    }
  };
  const goNext = () => {
    if (phase === 'READING' && pageIndex < pages.length - 1) {
      setPageIndex(pageIndex + 1);
      setPhase('TURNING_RIGHT');
    }
  };

  // Pick which sprite layer is currently active
  let activeStyle: React.CSSProperties;
  if (phase === 'OPENING')        activeStyle = open.style;
  else if (phase === 'CLOSING')   activeStyle = close.style;
  else if (phase === 'TURNING_LEFT')  activeStyle = turnLeft.style;
  else if (phase === 'TURNING_RIGHT') activeStyle = turnRight.style;
  else                            activeStyle = lastFrameStyle;

  const showContent = phase === 'READING';
  const currentPage = pages[Math.min(pageIndex, pages.length - 1)];

  return (
    <div
      className="book-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div className="book-stage" style={{ width: W, height: H }}>
        {/* Animated book sprite */}
        <div className="book-sprite" style={activeStyle} />

        {/* Content overlay (fades in once book is open) */}
        {showContent && currentPage && (
          <div className="book-pages fade-in" key={currentPage.id}>
            {currentPage.render()}
          </div>
        )}

        {/* Close button */}
        {phase === 'READING' && (
          <button className="book-close" onClick={handleClose} aria-label="Close book">✕</button>
        )}

        {/* Page-turn nav */}
        {phase === 'READING' && pages.length > 1 && (
          <>
            <button className="page-turn prev" onClick={goPrev} disabled={pageIndex === 0}>‹</button>
            <button className="page-turn next" onClick={goNext} disabled={pageIndex === pages.length - 1}>›</button>
            <div className="book-page-num">
              {pageIndex + 1} / {pages.length}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
