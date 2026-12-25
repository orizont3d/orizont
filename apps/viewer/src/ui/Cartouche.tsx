// The cartouche in the app (M7, E17): the same technical-drawing title block as the exported frame, as DOM, shown in
// photo mode (`p=1`) so a screenshot carries title, place, date and time, drawn by, scale, north, projection and the
// sources with their licences. The numbers come from the live camera and clock.
import './Cartouche.styles.css';
import { useEffect, useState } from 'react';
import type { Lang } from '../core/types';
import type { CardsLook } from './draw-cards';
import { scaleBar, scaleHolds } from '../core/scale';
import { scaleRatio } from '../core/plan';

import { catalogPair } from '../i18n';
interface Props {
  title: string;
  place: string;
  /** 'YYYY-MM-DDTHH:MM' of the place, or undefined = now. */
  clock?: string;
  timeZone: string;
  cam?: { lng: number; lat: number; zoom: number; bearing: number; pitch: number };
  projection: string;
  sources: { source: string; license: string }[];
  look: CardsLook;
  lang: Lang;
  /** Plan mode: the numeric scale is added, as on a drawn plan. */
  plan?: boolean;
  /** The story step's key, a row a colour, under the title. */
  legend?: { title?: string; items: { color: string; label: string }[] };
}

const T = catalogPair('cartouche');

export function Cartouche({ title, place, clock, timeZone, cam, projection, sources, look, lang, plan, legend }: Props) {
  const t = T[lang];
  // Without a clock the cartouche shows now, read once a minute (not on every render).
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { if (clock) return; const id = window.setInterval(() => setNow(new Date()), 60000); return () => window.clearInterval(id); }, [clock]);
  const when = clock ? `${clock.slice(0, 10)}  ${clock.slice(11, 16)}` : new Intl.DateTimeFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(now);
  const bar = cam && look.cartoucheScale && scaleHolds(cam.pitch) ? scaleBar(cam.lat, cam.zoom) : null;
  return (
    <section className={`cartouche is-${look.cartouchePosition}`} aria-label={t.label} style={{ opacity: look.cartoucheOpacity }}>
      <h2>{title}</h2>
      {legend && legend.items.length > 0 && (
        <ul className="cartouche-legend mono small" aria-label={legend.title ?? t.key}>
          {legend.items.map((it) => <li key={it.label}><span className="swatch" style={{ background: it.color }} aria-hidden="true" />{it.label}</li>)}
        </ul>
      )}
      <dl>
        <dt>{t.place}</dt><dd>{place}</dd>
        <dt>{t.when}</dt><dd className="mono">{when}</dd>
        {look.drawnBy && <><dt>{t.drawn}</dt><dd>{look.drawnBy}</dd></>}
        <dt>{t.projection}</dt><dd>{plan ? `${projection}, ${t.plan}` : projection}</dd>
        {plan && cam && <><dt>{t.scale}</dt><dd className="mono">{scaleRatio(cam.lat, cam.zoom).label}</dd></>}
      </dl>
      {(bar || (cam && look.cartoucheNorth)) && (
        <div className="cartouche-instruments">
          {bar && <div className="cartouche-scale"><span className="eyebrow">{t.scale}</span><span className="bar" style={{ width: `${Math.round(bar.px)}px` }} aria-hidden="true" /><span className="mono small">{bar.label}</span><span className="small muted">{t.approx}</span></div>}
          {cam && look.cartoucheNorth && (
            <div className="cartouche-north" role="img" aria-label={`${t.north}: ${Math.round(((360 - cam.bearing) % 360 + 360) % 360)}°`}>
              <svg viewBox="-20 -20 40 40" width="34" height="34" style={{ transform: `rotate(${-cam.bearing}deg)` }} aria-hidden="true">
                <circle r="17" fill="none" stroke="currentColor" strokeWidth="1" />
                <path d="M0,-16 L-5,4 L0,0 L5,4 Z" fill="var(--accent-primary)" />
              </svg>
              <span className="mono small">N</span>
            </div>
          )}
        </div>
      )}
      {look.cartoucheSources && sources.length > 0 && (
        <div className="cartouche-sources">
          <span className="eyebrow">{t.sources}</span>
          <ul className="mono small">{sources.map((s) => <li key={s.source + s.license}>{s.source} ({s.license})</li>)}</ul>
        </div>
      )}
    </section>
  );
}

/** The viewfinder corners over the map in photo mode, the same geometry as in the exported frame. */
export function Viewfinder({ size, inset, cross }: { size: number; inset: number; cross: boolean }) {
  const arm = `${size}vmin`, ins = `${inset}vmin`;
  const corner = (v: 'top' | 'bottom', h: 'left' | 'right') => ({ position: 'absolute' as const, [v]: ins, [h]: ins, width: arm, height: arm, [`border${v === 'top' ? 'Top' : 'Bottom'}`]: '2px solid var(--text-primary)', [`border${h === 'left' ? 'Left' : 'Right'}`]: '2px solid var(--text-primary)' });
  return (
    <div className="viewfinder" aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.85, zIndex: 2 }}>
      <span style={corner('top', 'left')} /><span style={corner('top', 'right')} /><span style={corner('bottom', 'right')} /><span style={corner('bottom', 'left')} />
      {cross && <span style={{ position: 'absolute', left: '50%', top: '50%', width: `calc(${arm} * 0.7)`, height: `calc(${arm} * 0.7)`, transform: 'translate(-50%, -50%)', background: 'linear-gradient(var(--text-primary), var(--text-primary)) center / 100% 2px no-repeat, linear-gradient(var(--text-primary), var(--text-primary)) center / 2px 100% no-repeat' }} />}
    </div>
  );
}

