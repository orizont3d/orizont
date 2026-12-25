// On the first place a visit opens, one discreet line says what can be done there, the same pattern as the start's
// one line: it goes at the first click (a tap, or Enter on a button, is a click) and does not come back in this
// visit. It names a building only where the place has buildings to click.
import './place-hint.css';
import { useEffect, useState } from 'react';
import type { Lang } from '../core/types';

const T = {
  en: { buildings: 'Click a building, or open Stories', stories: 'Open Stories to play this place\'s map stories' },
  ro: { buildings: 'Dă clic pe o clădire sau deschide Povești', stories: 'Deschide Povești ca să pornești poveștile acestui loc' },
};

/** Gone for the rest of the visit once a click has dismissed it. */
let dismissed = false;

export function PlaceHint({ lang, buildings }: { lang: Lang; buildings: boolean }) {
  const [shown, setShown] = useState(!dismissed);
  useEffect(() => {
    if (!shown) return;
    const off = () => { dismissed = true; setShown(false); };
    document.addEventListener('click', off, { capture: true, once: true });
    return () => document.removeEventListener('click', off, { capture: true });
  }, [shown]);
  if (!shown) return null;
  return <p className="place-hint panel" role="status">{buildings ? T[lang].buildings : T[lang].stories}</p>;
}
