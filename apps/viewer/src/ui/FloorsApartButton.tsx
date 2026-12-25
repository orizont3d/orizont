// The interior's floors taken apart and put back (core/floor-explode.ts), from the interior's panel. A button
// whose name says what it will do (the keyboard and a screen reader have it); under reduced motion the floors jump. The floor
// list stays the module's own (the sub-view buttons and its table).
import { useEffect, useState } from 'react';
import { floorsApartWanted, onFloorsApart, setFloorsApart } from '../core/floor-explode';
import { prefersReducedMotion } from '../core/motion';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('floorsApartButton');

export function FloorsApartButton({ lang }: { lang: Lang }) {
  const [apart, setApart] = useState(floorsApartWanted);
  useEffect(() => onFloorsApart(() => setApart(floorsApartWanted())), []);
  const t = T[lang];
  return (
    <p className="small">
      <button type="button" className={apart ? 'is-active' : ''} onClick={() => setFloorsApart(!apart, prefersReducedMotion())}>
        {apart ? t.together : t.apart}
      </button>{' '}
      <span className="muted">{t.note}</span>
    </p>
  );
}
