// The altitude bar (finish F24, the school atlas): while the hypsometric tint is on, a vertical bar with the tint's
// ramp and its heights in metres, the way an atlas keys its colours. The heights are the stretch in view (read
// after each move settles, the same range the map paints) or the fixed min / max of the look. Beside the legend.
import { useEffect, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { altitudeTicks, colourAt, rampOf } from '../core/hypso';
import { fxOf } from '../core/fx';
import type { Lang, Theme } from '../core/types';
import { hypsoRange } from '../map/three-layers';

import { text } from '../i18n';
interface Props { map: MLMap; theme: Theme; lang: Lang }

export default function AltitudeBar({ map, theme, lang }: Props) {
  const look = fxOf(theme).hypso;
  const [range, setRange] = useState<{ min: number; max: number } | null>(null);
  useEffect(() => {
    const read = () => setRange(look.stretch ? hypsoRange(map) : { min: look.min, max: look.max });
    read();
    map.on('idle', read);
    return () => { map.off('idle', read); };
  }, [map, look.stretch, look.min, look.max]);
  if (!range || !look.enabled) return null;
  const ramp = rampOf(look.ramp, theme.palette.ramp);
  // The gradient top to bottom, high to low, the same gamma as the tint.
  const stops = Array.from({ length: 13 }, (_, i) => `${colourAt(ramp, Math.pow(1 - i / 12, 1 / look.gamma))} ${(100 * i) / 12}%`).join(', ');
  const ticks = altitudeTicks(range.min, range.max);
  const h = 150;
  return (
    <div className="panel altitude-bar" aria-label={text(lang, 'map.altitudeInMeters')} role="img"
      style={{ position: 'absolute', right: 16, bottom: 'calc(var(--time-h, 120px) + 24px)', zIndex: 18, padding: '6px 8px', display: 'flex', gap: 8, alignItems: 'stretch' }}>
      <div style={{ width: 14, height: h, borderRadius: 3, background: `linear-gradient(180deg, ${stops})`, border: '1px solid var(--border-strong, #666)' }} />
      <div className="mono small" style={{ position: 'relative', width: 44, height: h }}>
        {ticks.map((t) => (
          <span key={t} style={{ position: 'absolute', left: 0, top: `${(100 * (range.max - t)) / Math.max(1, range.max - range.min)}%`, transform: 'translateY(-50%)', whiteSpace: 'nowrap' }}>{t} m</span>
        ))}
      </div>
    </div>
  );
}
