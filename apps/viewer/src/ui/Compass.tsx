// The compass as a screen instrument (element 14): a small rose turning with the map, north always pointing north.
import type { Lang } from '../core/types';

import { text as i18nText } from '../i18n';
export function Compass({ bearing, lang }: { bearing: number; lang: Lang }) {
  const deg = Math.round(((bearing % 360) + 360) % 360);
  return (
    <div className="map-compass panel" role="img" aria-label={i18nText(lang, 'map.compassNorthAtDegrees', { deg })}>
      <svg viewBox="-20 -20 40 40" width="40" height="40" aria-hidden="true" style={{ transform: `rotate(${-bearing}deg)` }}>
        <circle r="17" fill="none" stroke="currentColor" strokeOpacity="0.35" />
        <path d="M0 -11 L4 0 L0 3 L-4 0 Z" fill="var(--accent-graphic)" />
        <path d="M0 11 L4 0 L0 -3 L-4 0 Z" fill="currentColor" fillOpacity="0.45" />
        <text y="-12.5" textAnchor="middle" fontSize="6" fill="currentColor">N</text>
      </svg>
    </div>
  );
}
