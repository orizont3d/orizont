// The watercolour over the live map: the view painted once its tiles are in (4 s at most), then built
// up pass by pass on its own clock (the clip's own is ui/watercolour-clip.ts); reduced motion shows the finished
// painting. While the map moves the sheet steps aside; when it stops, the new view is painted again (finished at once).
import { useEffect, useRef } from 'react';
import { browserEnv, WatercolourArt } from '../core/watercolour/art';
import { watercolourLength, type WatercolourLook } from '../core/watercolour/look';
import { canvasDpr } from '../core/pixel-budget';
import { prepareWatercolour, readWatercolour, watercolourMap, watercolourReady } from '../map/watercolour';

export function WatercolourPaper({ look, reducedMotion }: { look: WatercolourLook; reducedMotion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(look);
  useEffect(() => {
    const c = ref.current;
    const map = watercolourMap()?.map;
    if (!c || !map) return;
    let art: WatercolourArt | null = null, raf = 0, poll = 0, gone = false, t0 = 0, finished = false, moving = false;
    const frame = () => {
      const g = c.getContext('2d');
      if (!g || !art) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      if (moving) return;
      const t = reducedMotion || finished ? Infinity : (performance.now() - t0) / 1000;
      art.drawFrameAt(g, t);
      if (t !== Infinity && t < watercolourLength(look) + 0.1) raf = requestAnimationFrame(frame);
      else finished = true;
    };
    const paint = (since: number) => {
      if (gone) return;
      prepareWatercolour();
      if (!watercolourReady() && performance.now() - since < 4000) { poll = window.setTimeout(() => paint(since), 250); return; }
      const w = c.clientWidth, h = c.clientHeight, dpr = canvasDpr(w, h);
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const lot = readWatercolour(look);
      if (!lot) return;
      art?.dispose();
      art = new WatercolourArt(lot, c.width, c.height, look, browserEnv());
      if (!t0) t0 = performance.now();
      cancelAnimationFrame(raf);
      frame();
    };
    const onMove = () => { if (!moving) { moving = true; frame(); } };
    const onEnd = () => { moving = false; clearTimeout(poll); poll = window.setTimeout(() => paint(performance.now()), 400); };
    map.on('movestart', onMove); map.on('moveend', onEnd);
    paint(performance.now());
    return () => { gone = true; cancelAnimationFrame(raf); clearTimeout(poll); map.off('movestart', onMove); map.off('moveend', onEnd); art?.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reducedMotion]);
  return <canvas ref={ref} className="torn-paper drawn-paper watercolour-paper" aria-hidden="true" />;
}
