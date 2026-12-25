// Space behind the globe on the start screen: a canvas of stars (seeded, so the sky is the same every time), a faint
// twinkle unless the visitor prefers reduced motion. The real HYG stars come with the Three.js layer.
import { useEffect, useRef } from 'react';
import { canvasDpr } from '../core/pixel-budget';

interface Props { reducedMotion: boolean }

function mulberry(seed: number) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function Stars({ reducedMotion }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const rnd = mulberry(30);
    const stars = Array.from({ length: 1400 }, () => ({ x: rnd(), y: rnd(), r: 0.3 + rnd() * 1.1, a: 0.25 + rnd() * 0.7, p: rnd() * Math.PI * 2, warm: rnd() < 0.12 }));
    let raf = 0;
    const draw = (now: number) => {
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = canvasDpr(w, h);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const tw = reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(now / 900 + s.p);
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.warm ? '#ffd166' : '#d2ffff';
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => { if (reducedMotion) draw(0); });
    ro.observe(canvas);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [reducedMotion]);
  return <canvas ref={ref} className="stars" aria-hidden="true" />;
}
