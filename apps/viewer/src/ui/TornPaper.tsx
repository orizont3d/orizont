// Torn paper over the live map: a canvas the size of the map, the sheet tearing open from the moment it is turned on
// (with reduced motion: drawn already half open, still). The export draws the same into its frames.
import { useEffect, useRef } from 'react';
import { tearOpen, type TearLook } from '../core/torn-paper';
import { drawTear, fibreTile } from './torn-paper-draw';
import { canvasDpr } from '../core/pixel-budget';

export function TornPaper({ look, paper, reducedMotion }: { look: TearLook; paper: string; reducedMotion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const fibres = fibreTile(256, look.seed);
    let raf = 0;
    const t0 = performance.now();
    const frame = () => {
      const w = c.clientWidth, h = c.clientHeight, dpr = canvasDpr(w, h);
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const t = (performance.now() - t0) / 1000;
      const open = reducedMotion ? 0.55 : tearOpen(look, t);
      drawTear(g, w, h, look, open, paper, fibres);
      if (!reducedMotion && open < 1) raf = requestAnimationFrame(frame);
    };
    frame();
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); frame(); });
    ro.observe(c);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [look, paper, reducedMotion]);
  return <canvas ref={ref} className="torn-paper" aria-hidden="true" />;
}
