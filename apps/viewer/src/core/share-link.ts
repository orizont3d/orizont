// The Share button's two links and the system's share sheet. A story shares as the address of its static page
// (/zi/<id>/, with the preview card; the page forwards into the app), "this view" stays the app's own link. The
// system's share sheet (navigator.share) is only for a touch device and only on the press of the button (MDN: it needs
// HTTPS and a user gesture, and it is not available everywhere), so the panel stays as the fallback. Pure, except
// `nativeShareFor`.
import type { Lang } from './types';
import { pageUrl } from './seo-files';

/** The static page of a story: `<origin><base>zi/<id>/` (Romanian) or `.../en/`. Null without a story. */
export function storyShareUrl(href: string, storyId: string | undefined, lang: Lang, base = '/'): string | null {
  if (!storyId || !/^[\w-]+$/.test(storyId)) return null;
  try {
    const u = new URL(href);
    return pageUrl(`${u.origin}${base.replace(/\/$/, '')}`, storyId, lang);
  } catch { return null; }
}

/** The address of this view as it is shared: without the reader's own panels (`open`, core/ui-simple.ts) and without
 *  the way back from a story (`from-story`, core/from-story.ts); the one who opens it gets the view, with the panels
 *  they choose. */
export function sharedView(href: string): string {
  try {
    const u = new URL(href);
    if (!u.searchParams.has('open') && !u.searchParams.has('from-story')) return href;
    u.searchParams.delete('open'); u.searchParams.delete('from-story');
    return u.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%2F/g, '/');
  } catch { return href; }
}

export interface ShareData { title: string; text: string; url: string }

/** What the system's sheet gets: the story's title and page when a story is open, else the place and this view. */
export function shareData(o: { href: string; lang: Lang; place: string; story?: { id: string; title: string; day: number }; product: string; base?: string }): ShareData {
  const page = o.story && o.story.day > 0 ? storyShareUrl(o.href, o.story.id, o.lang, o.base) : null;
  return o.story && page ? { title: o.story.title, text: o.product, url: page } : { title: o.product, text: o.place, url: o.href };
}

interface Nav { share?: (d: ShareData) => Promise<void>; canShare?: (d: ShareData) => boolean }
/** The system's share sheet, when this device should use it: a touch device (a coarse pointer) whose browser can share
 *  this data. Null otherwise: the panel opens as before. */
export function nativeShareFor(data: ShareData, nav: Nav | undefined = typeof navigator === 'undefined' ? undefined : (navigator as unknown as Nav), coarse: boolean = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches): (() => Promise<void>) | null {
  if (!nav || typeof nav.share !== 'function' || !coarse) return null;
  if (typeof nav.canShare === 'function' && !nav.canShare(data)) return null;
  return () => nav.share!(data);
}
