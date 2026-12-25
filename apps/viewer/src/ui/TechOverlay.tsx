// The technical clips' overlay: title and sentence top-left, the measured frame rate top-right, in the cards' mono
// type. Decorative for the screen recording; the frame rate is announced to nobody.
import { useEffect, useState } from 'react';
import { fpsOf, type TechOverlayLook } from '../core/tech-overlay';

export function TechOverlay({ look }: { look: TechOverlayLook }) {
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const times: number[] = [];
    let last = 0;
    const tick = (t: number) => {
      times.push(t);
      if (times.length > 61) times.shift();
      if (t - last > 500) { last = t; setFps(fpsOf(times)); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const box = { position: 'absolute', zIndex: 21, padding: '8px 12px', background: 'rgba(10,14,20,0.62)', color: '#e8eef4', font: '500 13px var(--font-mono)', borderRadius: 4, pointerEvents: 'none' } as const;
  if (look.style === 'terminal') {
    // A terminal band across the top, green mono on black, the frame rate at its right end.
    return (
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 21, padding: '8px 16px', background: '#000000', color: '#39ff6a', font: '500 13px var(--font-mono)', display: 'flex', gap: 16, justifyContent: 'space-between', pointerEvents: 'none' }}>
        <span>{'> '}{look.title}{look.sentence ? ` :: ${look.sentence}` : ''}<span style={{ opacity: 0.7 }}>_</span></span>
        <span>{fps === null ? '... fps' : `${fps} fps`}</span>
      </div>
    );
  }
  return (
    <>
      <div aria-hidden="true" style={{ ...box, left: 16, top: 16, maxWidth: 'min(520px, 60vw)' }}>
        {look.title && <strong style={{ display: 'block', fontSize: 15 }}>{look.title}</strong>}
        {look.sentence && <span>{look.sentence}</span>}
      </div>
      <div aria-hidden="true" style={{ ...box, right: 16, top: 16 }}>{fps === null ? '... fps' : `${fps} fps`}</div>
    </>
  );
}
