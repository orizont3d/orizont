import { linkFlags } from './story-flags';

export const FROM_STORY = 'from-story';

/** The app's link to the place's open Stories list, story `id` focused in it: the link's language and its switches
 *  kept, a story's own switches (and the dev link to every step) left out. */
export function storiesListLink(search: string, place: string, id?: string): string {
  const cur = new URLSearchParams(search), q = new URLSearchParams();
  q.set('place', cur.get('place') || place);
  q.set('open', 'stories');
  if (id && /^[\w-]+$/.test(id)) q.set(FROM_STORY, id);
  const l = cur.get('l');
  if (l === 'en' || l === 'ro') q.set('l', l);
  for (const f of linkFlags(search)) q.append('f', f);
  return `?${q.toString().replace(/%2C/g, ',')}`;
}

let pending: string | null = null;

/** Reads `from-story` from the address and takes it out of it (main.tsx, once, before the app's first render). */
export function readFromStory(loc: Pick<Location, 'search' | 'pathname' | 'hash'> = location, hist: Pick<History, 'replaceState' | 'state'> = history): string | null {
  const q = new URLSearchParams(loc.search), id = q.get(FROM_STORY);
  if (id === null) return pending;
  q.delete(FROM_STORY);
  const rest = q.toString().replace(/%2C/g, ',');
  try { hist.replaceState(hist.state, '', `${loc.pathname}${rest ? `?${rest}` : ''}${loc.hash}`); } catch { /* no history: the app's first rewrite drops it */ }
  pending = /^[\w-]+$/.test(id) ? id : null;
  return pending;
}

/** The story to focus in the list (null when the link did not come from one), until `doneFromStory`. */
export const pendingFromStory = (): string | null => pending;
/** The list has focused it: later openings of the list leave the focus where it is. */
export function doneFromStory(): void { pending = null; }
