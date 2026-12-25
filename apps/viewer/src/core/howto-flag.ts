// The how-to links and the tour's automatic start. HOWTO_DEFAULT says whether the links are on at launch for every
// visitor; with it false, `?f=howto` (also in a list: `?f=howto,other`) turns them on for the visit: a "How-to guides"
// item in the "..." menu, a link in the footer, a "Learn more" link in the tour's bubble, and the public tour starts
// by itself at the first plain visit. Off: no link, no automatic start. The pages are static files in public/
// (howto*.html).
import type { Lang } from './types';

export const HOWTO_FLAG = 'howto';

/** True = the how-to links and the tour's start on for every visitor at launch. */
export const HOWTO_DEFAULT = true;

/** True when the how-to links are on for this link: on at launch, else when the query string carries `f=howto`. */
export function howtoOn(search: string = typeof location !== 'undefined' ? location.search : '', byDefault: boolean = HOWTO_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(HOWTO_FLAG);
}

/** The tour's automatic start is its own switch, apart from the how-to links. In the public build the tour starts only
 *  on request ("Start here", "Take the tour again"), so this is false at launch even with HOWTO_DEFAULT on; `?f=howto`
 *  written in the link still starts it, for a test. */
export const TOUR_AUTO_DEFAULT = false;

export const tourAutoAllowed = (isPublic: boolean, search?: string, byDefault: boolean = TOUR_AUTO_DEFAULT): boolean => !isPublic || howtoOn(search, byDefault);

/** The list page. */
export const HOWTO_INDEX = 'howto.html';

export interface HowtoPage { id: 'story' | 'move' | 'search' | 'sources' | 'language'; href: string; title: string }

/** The pages, in the order a first visit needs them (English only for now). */
export const HOWTO_PAGES: readonly HowtoPage[] = [
  { id: 'story', href: 'howto-story.html', title: 'Open a story' },
  { id: 'move', href: 'howto-move.html', title: 'Move the map' },
  { id: 'search', href: 'howto-search.html', title: 'Search for a place' },
  { id: 'sources', href: 'howto-sources.html', title: 'Read the sources' },
  { id: 'language', href: 'howto-language.html', title: 'Change the language' },
];

/** The page a tour step points at, by the step's first anchor (the public tour: search and stories; Share has no page). */
export const TOUR_MORE: Readonly<Record<string, HowtoPage['id']>> = { search: 'search', stories: 'story' };

/** The "Learn more" link of a tour step, or null when the flag is off or the step has no page. */
export function tourMoreHref(anchor: string, on: boolean = howtoOn()): string | null {
  if (!on) return null;
  const id = TOUR_MORE[anchor];
  return id ? HOWTO_PAGES.find((p) => p.id === id)!.href : null;
}

/** The links' names; the pages are in English, so the Romanian names say it. */
export const HOWTO_TEXT: Record<Lang, { guides: string; more: string }> = {
  en: { guides: 'How-to guides', more: 'Learn more' },
  ro: { guides: 'Ghiduri de folosire (în engleză)', more: 'Află mai mult (în engleză)' },
};
