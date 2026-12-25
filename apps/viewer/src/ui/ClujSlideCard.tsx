// The card is drawn on a 16:9 frame of its own and the card's box is laid on the visible canvas. The move plays once
// from the step's start, on the card's own seconds; under reduced motion it shows its end (the outline at the Equator)
// at once. The text alternative: the card's title, enlargement note and both labels as text under the canvas.
import { useEffect, useRef, useState } from 'react';
import { places } from '../core/config';
import { fillNumbers, useManifest, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import { clujOutline, drawClujSlide, preloadClujSlide, type ClujSlideFx } from './clip-overlay/cluj-slide';

const FRAME = { w: 1920, h: 1080 } as const;

/** The card's words as text (the canvas's alternative): the figures and the enlargement filled as on the card. */
export function clujSlideText(fx: ClujSlideFx, manifest: Manifest | null, lang: Lang): string[] {
  const mag = String(fx.magnify ?? 30), fill = (t: string) => fillNumbers(t.replace('{magnify}', mag), manifest, lang);
  return [fx.title[lang], fx.enlarged[lang], fx.factorLabel?.[lang] ?? '', fx.startLabel[lang], fx.endLabel[lang]].filter(Boolean).map(fill).filter((t) => !/\{[\w-]+\.[\w-]+\}/.test(t));
}

export function ClujSlideCard({ fx, place, lang, ui }: { fx: ClujSlideFx; place: string; lang: Lang; ui: string }) {
  const manifest = useManifest(places[place] ?? { id: place } as never);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(!!clujOutline(fx.src));
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => { if (!clujOutline(fx.src)) void preloadClujSlide(fx.src).then(() => setReady(!!clujOutline(fx.src))); }, [fx.src]);
  useEffect(() => {
    const c = canvas.current, outline = clujOutline(fx.src);
    if (!c || !outline || !manifest) return;
    const frame = document.createElement('canvas'); frame.width = FRAME.w; frame.height = FRAME.h;
    const fg = frame.getContext('2d'), g = c.getContext('2d');
    if (!fg || !g) return;
    // the card held whole: from its fade-in to the end of the move, then kept there (no fade-out in the panel)
    const at = fx.at ?? 0.3, moveTo = fx.moveTo ?? (fx.moveAt ?? at + 0.8) + 2.2, hold = { ...fx, at: 0, to: undefined };
    const draw = (u: number) => {
      fg.clearRect(0, 0, FRAME.w, FRAME.h);
      const box = drawClujSlide(fg, FRAME.w, FRAME.h, '16x9', hold, u, moveTo + 60, outline, manifest, lang, { ui, text: '#2b2420', secondary: '#4a3f35', accent: '#a0522d' }, 0, reduced);
      if (!box) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), cw = c.clientWidth || 360, ch = (cw * box.h) / box.w;
      c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); c.style.height = `${ch}px`;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      g.drawImage(frame, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
    };
    if (reduced) { draw(moveTo + 1); return; }
    let raf = 0; const start = performance.now();
    const tick = (now: number) => { const u = 0.6 + (now - start) / 1000; draw(u); if (u < moveTo + 0.5) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fx, manifest, lang, ui, ready, reduced]);
  const words = clujSlideText(fx, manifest, lang);
  return (
    <figure className="cluj-slide-card">
      <canvas ref={canvas} style={{ width: '100%', display: 'block' }} role="img" aria-label={words[0] ?? fx.title[lang]} />
      <figcaption className="small">{words.slice(1).map((t) => <span key={t} style={{ display: 'block' }}>{t}</span>)}</figcaption>
    </figure>
  );
}
