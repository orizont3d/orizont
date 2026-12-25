// The scanner: a mirror of the map (map/mirror-map.ts) drawn with what the city is made of (x-ray, year built,
// the old map), shown only inside a band or circle that sweeps the view on the shared clock. A pause and a
// position slider are the keyboard's way; reduced motion leaves it still, half and half. Loaded only when on.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Map as MLMap } from 'maplibre-gl';
import type { Lang, Place, Theme } from '../core/types';
import type { OdModule } from '../core/module';
import { animSeconds } from '../core/anim-clock';
import { SCAN_INSIDE, scanAt, scanClip, type ScanLook } from '../core/scan';
import { addModuleLayers, mirrorMap } from '../map/mirror-map';

import { catalogPair } from '../i18n';
interface Props { main: MLMap; place: Place; theme: Theme; insideTheme: Theme; modules: OdModule[]; look: ScanLook; reducedMotion: boolean; lang: Lang }

const T = catalogPair('scannerView');

export function ScannerView({ main, place, theme, insideTheme, modules, look, reducedMotion, lang }: Props) {
  const t = T[lang];
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const [running, setRunning] = useState(!reducedMotion);
  const [pos, setPos] = useState(0.5);
  // Under reduced motion it stands half and half until the slider is moved.
  const [manual, setManual] = useState(false);
  const inside = SCAN_INSIDE[look.inside];

  useEffect(() => {
    if (!host.current) return;
    const { dispose } = mirrorMap(host.current, main, place, insideTheme, (m) => addModuleLayers(m, place, insideTheme, modules));
    return dispose;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [main, place.id, insideTheme.id, modules.map((m) => m.id).join()]);

  // The sweep: the clip and the label move every frame without a React render.
  useEffect(() => {
    const el = host.current, lab = label.current;
    if (!el) return;
    const show = (p: number) => {
      el.style.clipPath = scanClip(look.shape, p, look.width, reducedMotion && !manual);
      if (lab) lab.style.left = look.shape === 'band' && !(reducedMotion && !manual) ? `${(look.width / 2 + p * (1 - look.width)) * 100}%` : '75%';
    };
    if (!running || reducedMotion) { show(pos); return; }
    let raf = 0;
    const tick = () => { show(scanAt(animSeconds(), look.period)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, pos, manual, look.shape, look.width, look.period, reducedMotion]);

  return createPortal(
    <div className="scanner" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}>
      <div ref={host} aria-hidden="true" style={{ position: 'absolute', inset: 0, borderLeft: 0 }} />
      <span ref={label} className="mono small" aria-hidden="true" style={{ position: 'absolute', top: 10, transform: 'translateX(-50%)', padding: '2px 6px', background: theme.ui?.['surface-panel'] ?? '#fff', color: theme.ui?.['accent-primary'] ?? theme.palette.accent, letterSpacing: '0.15em' }}>{inside.label[lang]}</span>
      <div className="panel" role="group" aria-label={`${t.group}: ${inside.label[lang]}`} style={{ position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', pointerEvents: 'auto', display: 'flex', gap: 8, alignItems: 'center', padding: '6px 10px' }}>
        {!reducedMotion && <button type="button" className="chip" aria-pressed={running} onClick={() => setRunning((r) => !r)}>{running ? t.pause : t.play}</button>}
        <label className="small">{t.pos} <input type="range" min={0} max={1} step={0.01} value={pos} onChange={(e) => { setRunning(false); setManual(true); setPos(Number(e.target.value)); }} /></label>
      </div>
    </div>,
    main.getContainer(),
  );
}
