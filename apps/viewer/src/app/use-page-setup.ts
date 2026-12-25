import { useEffect } from 'react';
import { productLine } from '../core/demo';
import type { AppState, Lang, Place } from '../core/types';
import { installNoSelect } from '../core/ui-select';

/** What the page itself says about the app: its language, its title, and no text selection on the controls. */
export function usePageSetup(lang: Lang, home: AppState['home'], place: Place) {
  // The page's language follows the UI (screen readers, and the map's own drawings such as the compass rose).
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { installNoSelect(); }, []);
  // The tab's title in the interface's language, with the place once in a city.
  useEffect(() => { const n = productLine(lang); document.title = home || !place ? n : `${n} · ${place.name[lang]}`; }, [lang, home, place]);
}
