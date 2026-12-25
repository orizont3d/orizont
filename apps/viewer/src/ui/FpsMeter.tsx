// Play only: an element of the page, never drawn on a clip's canvas, gone while the export dialog is open. Its own
// chunk, loaded with ?tune=1 only.
import { useEffect, useState } from 'react';
import { FPS_BAR, fpsOf } from '../core/fps';

export default function FpsMeter() {
  const [now, setNow] = useState<{ fps: number; low: number } | null>(null);
  useEffect(() => {
    let raf = 0, frames = 0, t0 = performance.now();
    const seconds: number[] = [];
    const tick = (t: number) => {
      frames++;
      if (t - t0 >= 1000) {
        const fps = fpsOf(frames, t - t0);
        seconds.push(fps); if (seconds.length > 5) seconds.shift();
        setNow({ fps, low: Math.min(...seconds) });
        frames = 0; t0 = t;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const ok = !now || now.low >= FPS_BAR;
  return (
    <div className="mono small" aria-hidden="true" data-fps={now ? Math.round(now.fps) : ''}
      style={{ position: 'fixed', top: 8, left: 8, zIndex: 10000, pointerEvents: 'none', padding: '2px 8px', borderRadius: 4, background: 'rgba(3, 6, 12, 0.8)', color: ok ? '#7fe3b0' : '#ffb454', fontVariantNumeric: 'tabular-nums' }}>
      {now ? `${Math.round(now.fps)} fps · min 5 s ${Math.round(now.low)} · ${ok ? '≥' : '<'} ${FPS_BAR}` : '... fps'}
    </div>
  );
}
