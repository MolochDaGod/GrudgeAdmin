import { useEffect, useRef, useState } from 'react';

/**
 * Sprite-sheet animator hook.
 *
 * Steps through frames of a sprite-sheet image laid out as a grid (cols x rows).
 * Returns a `style` you spread onto a div: it sets the background image,
 * sized to the displayed cell, with `background-position` advancing per frame.
 *
 * @param opts.url        public URL of the sheet
 * @param opts.cols       number of columns in the sheet
 * @param opts.rows       number of rows in the sheet
 * @param opts.totalFrames optional override (defaults to cols*rows)
 * @param opts.fps        playback speed (frames per second)
 * @param opts.loop       whether to loop forever (default false)
 * @param opts.reverse    play backwards (default false)
 * @param opts.playing    pause / resume control (default true)
 * @param opts.onComplete callback fired once when the last frame is reached
 * @param opts.displayWidth  rendered width in CSS pixels (frame width × scale)
 * @param opts.displayHeight rendered height in CSS pixels
 */
export interface SpriteSheetOptions {
  url: string;
  cols: number;
  rows: number;
  totalFrames?: number;
  fps?: number;
  loop?: boolean;
  reverse?: boolean;
  playing?: boolean;
  onComplete?: () => void;
  displayWidth: number;
  displayHeight: number;
}

export function useSpriteSheet(opts: SpriteSheetOptions) {
  const {
    url, cols, rows,
    totalFrames = cols * rows,
    fps = 30,
    loop = false,
    reverse = false,
    playing = true,
    onComplete,
    displayWidth,
    displayHeight,
  } = opts;

  const [frame, setFrame] = useState(reverse ? totalFrames - 1 : 0);
  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    finishedRef.current = false;
    setFrame(reverse ? totalFrames - 1 : 0);
  }, [url, reverse, totalFrames]);

  useEffect(() => {
    if (!playing) return;
    const stepMs = 1000 / fps;
    let last = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      if (now - last >= stepMs) {
        last = now;
        setFrame(prev => {
          let next = reverse ? prev - 1 : prev + 1;
          const done = reverse ? next < 0 : next >= totalFrames;
          if (done) {
            if (loop) {
              next = reverse ? totalFrames - 1 : 0;
            } else {
              if (!finishedRef.current) {
                finishedRef.current = true;
                onCompleteRef.current?.();
              }
              return prev;   // hold on last frame
            }
          }
          return next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, fps, totalFrames, loop, reverse]);

  const col = frame % cols;
  const row = Math.floor(frame / cols);

  const style: React.CSSProperties = {
    width:  displayWidth,
    height: displayHeight,
    backgroundImage: `url("${url}")`,
    backgroundSize: `${cols * displayWidth}px ${rows * displayHeight}px`,
    backgroundPosition: `-${col * displayWidth}px -${row * displayHeight}px`,
    backgroundRepeat: 'no-repeat',
    imageRendering: 'pixelated',
  };

  return { style, frame, finished: finishedRef.current };
}
