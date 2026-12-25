// The tune panel in frame: a small mono card on blue glass in the clip, with the REAL parameters of what is shown (the
// local time, the layer, the look, the light's exposure and the sun's height), so the clip reads as a tool at work,
// not a film. Off by default (fx.paramCard); for a couple of the clips with a clock.
import { useMemo } from 'react';
import { sunAt } from '../map/atmosphere';
import type { Place } from '../core/types';

interface Props { place: Place; t?: string; layer?: string; look: string; exposure: number; clock: string }

export function ParamCard({ place, t, layer, look, exposure, clock }: Props) {
  const sun = useMemo(() => sunAt(place, t), [place, t]);
  const row = (k: string, v: string) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}><span style={{ color: '#8fb3d9' }}>{k}</span><span style={{ color: '#e8f1ff' }}>{v}</span></div>;
  return (
    <div aria-hidden="true" style={{ position: 'absolute', right: 16, bottom: 'calc(var(--time-h, 120px) + 24px)', zIndex: 21, width: 230, padding: '10px 12px', borderRadius: 6, background: 'rgba(27,47,74,0.78)', border: '1px solid #2aa1ff', backdropFilter: 'blur(6px)', font: '500 11px var(--font-mono)', pointerEvents: 'none' }}>
      <div style={{ color: '#2aa1ff', marginBottom: 6, letterSpacing: '0.08em' }}>TUNE</div>
      {row('time', clock)}
      {row('sun', `${sun.altitude.toFixed(1)}° / ${Math.round(sun.azimuth)}°`)}
      {row('layer', layer ?? '-')}
      {row('look', look)}
      {row('exposure', exposure.toFixed(2))}
    </div>
  );
}
