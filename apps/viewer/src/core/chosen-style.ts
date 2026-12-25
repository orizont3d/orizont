// The map style chosen in the Style picker is kept in this browser only, under `od-style` (the privacy page says
// so), so the next visit opens in it. Nothing is sent and nothing else is kept. A `theme=` in the link wins over it,
// and so does a story's own theme. Storage may be off (a private window): then nothing is kept and nothing breaks. A
// stored value that is not a theme of this build reads as null.
export const CHOSEN_STYLE_KEY = 'od-style';

const THEME_ID = /^[a-z0-9][a-z0-9-]{0,60}$/;

/** The kept style when it is a theme this build has (`known`), else null. */
export function readChosenStyle(known: (theme: string) => boolean, storage: Pick<Storage, 'getItem'> | null = safe()): string | null {
  try {
    const v = storage?.getItem(CHOSEN_STYLE_KEY) ?? null;
    return v && THEME_ID.test(v) && known(v) ? v : null;
  } catch { return null; }
}
/** Keeps the style the reader chose (only a theme id, nothing else). */
export function saveChosenStyle(theme: string, storage: Pick<Storage, 'setItem'> | null = safe()): void {
  if (!THEME_ID.test(theme)) return;
  try { storage?.setItem(CHOSEN_STYLE_KEY, theme); } catch { /* storage off */ }
}
/** The theme a visit opens in: the link's `theme=` first, a story's own theme next, then the kept style, else the default. */
export function startTheme(search: string, fromLinkOrDefault: string, storyTheme: string | null, kept: string | null): string {
  if (new URLSearchParams(search).get('theme')) return fromLinkOrDefault;
  if (storyTheme) return storyTheme;
  return kept ?? fromLinkOrDefault;
}
function safe(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }
