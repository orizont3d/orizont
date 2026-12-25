// WCAG 2.2.2 (Pause, Stop, Hide): the flock of crows moves on its own, so a visitor can stop it. A real button (the
// keyboard and a screen reader have it), pressed = paused, its name says what it will do. With reduced motion (the
// system's or the app's own switch) the flock does not move, so there is nothing to pause and no button. Shown only
// while a flock is on the map.
import { useSyncExternalStore } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { crowsOn, crowsVersion, onCrowsChange, toggleCrowsPause } from '../map/crows';
import { prefersReducedMotion } from '../core/motion';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('crowsPauseButton');

export function CrowsPauseButton({ map, lang }: { map: MLMap; lang: Lang }) {
  useSyncExternalStore(onCrowsChange, crowsVersion, crowsVersion);
  const { present, paused } = crowsOn(map);
  if (!present || prefersReducedMotion()) return null;
  const t = T[lang];
  return (
    <div className="crows-pause">
      <button type="button" className="chip panel" aria-pressed={paused} onClick={() => toggleCrowsPause(map)}>
        {paused ? t.play : t.pause}
      </button>
      <span className="visually-hidden" role="status">{paused ? t.live.paused : t.live.moving}</span>
    </div>
  );
}
