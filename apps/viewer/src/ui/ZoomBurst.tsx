// The zoom burst: a canvas over the map that draws the radial streaks for half a second when `at` changes (the descent
// from the globe starts), then clears; nothing under reduced motion. Decorative.
import { useEffect, useRef } from 'react';
import { BURST_S, burstAt } from '../core/zoom-burst';
import { canvasDpr } from '../core/pixel-budget';

export function ZoomBurst({ at, reducedMotion }: { at: number; reducedMotion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !at || reducedMotion) return;
    const g = c.getContext('2d');
    if (!g) return;
    const dpr = canvasDpr(c.clientWidth, c.clientHeight);
    c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr);
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = (now - start) / 1000;
      g.clearRect(0, 0, c.width, c.height);
      const cx = c.width / 2, cy = c.height / 2, R = Math.hypot(cx, cy);
      g.lineWidth = 2 * dpr; g.lineCap = 'round';
      for (const s of burstAt(t)) {
        g.strokeStyle = `rgba(255,255,255,${s.alpha.toFixed(3)})`;
        g.beginPath();
        g.moveTo(cx + Math.cos(s.angle) * s.from * R, cy + Math.sin(s.angle) * s.from * R);
        g.lineTo(cx + Math.cos(s.angle) * s.to * R, cy + Math.sin(s.angle) * s.to * R);
        g.stroke();
      }
      if (t <= BURST_S) raf = requestAnimationFrame(frame); else g.clearRect(0, 0, c.width, c.height);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [at, reducedMotion]);
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 17 }} />;
}
