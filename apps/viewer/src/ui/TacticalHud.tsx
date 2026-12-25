// The tactical HUD over the live map: corner brackets, a reticle with a graduated ring on the view's centre, a mono
// column of the inspected layer's real values, a telemetry band with the clock in UTC and the camera, and the picture
// modes (thermal, night vision, CRT) as SVG filters on the map. Decor and framing only: every value shown here is also
// in the inspector and the data table, so the overlay is hidden from screen readers. Loaded only when fx.hud.tactical
// is on.
import { useEffect } from 'react';
import type { HudLook } from '../core/hud';

interface Props {
  title: string;
  values: { label: string; value: string }[];
  telemetry: string;
  mode: HudLook['tacticalMode'];
  reducedMotion: boolean;
}

// The HUD's own styles, loaded with it (not in the entry's CSS): mono caps, the theme's secondary accent as the HUD
// colour, thin lines; the text keeps a dark halo so it reads over any map.
const CSS = `
.tactical-hud { position: absolute; inset: 0; pointer-events: none; z-index: 2; color: var(--accent-secondary, #1aa6c9);
  font-family: var(--font-mono, ui-monospace, monospace); text-transform: uppercase; letter-spacing: 0.15em; font-size: max(11px, var(--text-floor, 0px)); }
.tactical-hud .hud-corner { position: absolute; width: 4.5vmin; height: 4.5vmin; border-color: currentColor; border-style: solid; border-width: 0; opacity: 0.85; }
.tactical-hud .hud-corner.top { border-top-width: 2px; } .tactical-hud .hud-corner.bottom { border-bottom-width: 2px; }
.tactical-hud .hud-corner.left { border-left-width: 2px; } .tactical-hud .hud-corner.right { border-right-width: 2px; }
.tactical-hud .hud-title { position: absolute; top: calc(2.5vmin + 10px); left: calc(2.5vmin + 12px); text-shadow: 0 0 3px #000; }
.tactical-hud .hud-values { position: absolute; left: calc(2.5vmin + 12px); top: 50%; transform: translateY(-50%); margin: 0;
  display: grid; gap: 4px; text-shadow: 0 0 3px #000; max-width: 28ch; }
.tactical-hud .hud-values div { display: flex; justify-content: space-between; gap: 2ch; border-bottom: 1px solid color-mix(in srgb, currentColor 35%, transparent); }
.tactical-hud .hud-values dd { margin: 0; color: var(--text-primary, #d9f3fa); }
.tactical-hud .hud-reticle { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
.tactical-hud .hud-reticle.lock { animation: od-hud-lock 300ms ease-out; }
@keyframes od-hud-lock { from { transform: translate(-50%, -50%) scale(1.35); opacity: 0.4; } to { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
.tactical-hud .hud-telemetry { position: absolute; left: 50%; bottom: calc(2.5vmin + 8px); transform: translateX(-50%); white-space: nowrap; text-shadow: 0 0 3px #000; }
.tactical-hud .hud-dots { display: inline-block; width: 10ch; height: 2px; margin-right: 1.5ch; vertical-align: middle;
  background: repeating-linear-gradient(90deg, currentColor 0 4px, transparent 4px 8px); }
.tactical-hud .hud-scanlines { position: absolute; inset: 0; background: repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0 1px, transparent 1px 3px); }
.tactical-hud .hud-vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%); }
.tactical-hud.mode-nvg { color: #29d17d; } .tactical-hud.mode-thermal { color: #ffffff; }
@media (prefers-reduced-motion: reduce) { .tactical-hud .hud-reticle { animation: none; } }
`;

// Inferno-like ramp for the thermal picture (black, violet, orange, yellow, white), as feComponentTransfer tables.
const THERMAL = { r: '0 0.54 1 1 1', g: '0 0.17 0.48 0.85 1', b: '0 0.89 0.1 0.3 1' };
const MODE_FILTER: Record<HudLook['tacticalMode'], string> = {
  normal: '',
  thermal: 'url(#od-hud-thermal)',
  nvg: 'url(#od-hud-nvg) contrast(1.15)',
  crt: 'contrast(1.12) saturate(0.85)',
};

function Reticle({ lock }: { lock: boolean }) {
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);
  return (
    <svg className={`hud-reticle${lock ? ' lock' : ''}`} viewBox="-70 -70 140 140" width="140" height="140">
      <circle r="58" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.7" />
      {ticks.map((a) => {
        const long = a % 30 === 0, r0 = long ? 50 : 54, rad = (a * Math.PI) / 180;
        return <line key={a} x1={Math.sin(rad) * r0} y1={-Math.cos(rad) * r0} x2={Math.sin(rad) * 58} y2={-Math.cos(rad) * 58} stroke="currentColor" strokeWidth={long ? 1.5 : 1} />;
      })}
      {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => <path key={`${x}${y}`} d={`M${x * 22} ${y * 12} L${x * 22} ${y * 22} L${x * 12} ${y * 22}`} fill="none" stroke="currentColor" strokeWidth="1.5" />)}
      <line x1="-8" y1="0" x2="8" y2="0" stroke="currentColor" strokeWidth="1" /><line x1="0" y1="-8" x2="0" y2="8" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

export function TacticalHud({ title, values, telemetry, mode, reducedMotion }: Props) {
  // The picture mode is a filter on the map element; it leaves with the HUD.
  useEffect(() => {
    const map = document.querySelector<HTMLElement>('.map');
    if (!map) return;
    const before = map.style.filter;
    map.style.filter = MODE_FILTER[mode];
    return () => { map.style.filter = before; };
  }, [mode]);
  const corner = (v: 'top' | 'bottom', h: 'left' | 'right') => ({ [v]: '2.5vmin', [h]: '2.5vmin' });
  return (
    <div className={`tactical-hud mode-${mode}`} aria-hidden="true">
      <style>{CSS}</style>
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <filter id="od-hud-thermal" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0" />
          <feComponentTransfer><feFuncR type="table" tableValues={THERMAL.r} /><feFuncG type="table" tableValues={THERMAL.g} /><feFuncB type="table" tableValues={THERMAL.b} /></feComponentTransfer>
        </filter>
        <filter id="od-hud-nvg" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0.1 0.2 0.05 0 0  0.35 0.7 0.15 0 0.02  0.12 0.25 0.06 0 0  0 0 0 1 0" />
        </filter>
      </svg>
      {(['top', 'bottom'] as const).flatMap((v) => (['left', 'right'] as const).map((h) => <span key={v + h} className={`hud-corner ${v} ${h}`} style={corner(v, h)} />))}
      <div className="hud-title">{title}</div>
      {values.length > 0 && (
        <dl className="hud-values">
          {values.map((v) => <div key={v.label}><dt>{v.label}</dt><dd>{v.value}</dd></div>)}
        </dl>
      )}
      {/* The reticle "locks" (300 ms) each time the view changes subject (a new key restarts it); never under reduced motion. */}
      <Reticle key={title} lock={!reducedMotion} />
      <div className="hud-telemetry"><span className="hud-dots" />{telemetry}</div>
      {mode === 'crt' && <div className="hud-scanlines" />}
      {mode !== 'normal' && <div className="hud-vignette" />}
    </div>
  );
}
