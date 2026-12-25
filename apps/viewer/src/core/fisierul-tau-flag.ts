// "Open a file" / "Your data" is free. The file is read in this browser only (the public core's reader,
// packages/core/src/userdata/), never uploaded or stored; its layer is the visitor's own, over any story or place, and
// never part of a story or a shared link. Off: no item, nothing fetched (a lazy chunk), nothing changes.
import type { Lang } from './types';

export const FILE_FLAG = 'fisierul-tau';

export const FILE_DEFAULT = false;

/** True when "Open a file" is on for this link: on by default, else when the query string carries `f=fisierul-tau`. */
export function fileOn(search: string = typeof location !== 'undefined' ? location.search : '', byDefault: boolean = FILE_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(FILE_FLAG);
}

/** The menu item's name. */
export const FILE_ITEM: Record<Lang, string> = { en: 'Open a file...', ro: 'Deschide un fișier...' };
