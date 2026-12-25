// The share controls, visible: one "Share" button in the top bar that opens a small panel with Copy link, Embed code
// and Save image (ui/ShareBody.tsx, loaded on the first press). A disclosure (APG): the button carries aria-expanded
// and aria-controls, Escape closes it and gives the focus back, and what each action does is said in words beside
// it. The embed code keeps the map's attribution (the iframe is the app in embed mode, which never hides it), and a
// saved image carries a strip with the credits (core/share-image.ts). Not shown in embed mode (the bar's actions are
// hidden).
import { Suspense, useEffect, useId, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import { lazyRetry as lazy } from '@orizont3d/data/load-retry';
import type { CapturableMap } from '../core/share-image';
import type { OdModule } from '../core/module';
import type { Lang, Place } from '../core/types';
import { SHARE_TEXT } from './share-text';
import { nativeShareFor, shareData, sharedView, storyShareUrl } from '../core/share-link';
import { productLine } from '../core/demo';
import { useExclusive } from './use-exclusive';

const ShareBody = lazy(() => import('./ShareBody'));

interface Props {
  lang: Lang;
  /** The place's name, for the embed's title and the image's file and strip. */
  place: string;
  /** The address of this exact view (window.location.href in the app). */
  href: string;
  map: CapturableMap | null;
  /** C10b: the layers in view and their place, for the one license gate: a layer on a withheld source leaves the link
   *  and the embed (with the reason shown), and the image is not saved while it is drawn. Optional: none = as before. */
  gate?: { mods: (OdModule | undefined)[]; place: Place };
  /** The story that is open (its title, its day), so a phone shares its page and the panel offers its link. */
  story?: { id: string; title: string; day: number };
}

export function SharePanel({ lang, place, href, map, gate, story }: Props) {
  const t = SHARE_TEXT[lang];
  const [open, setOpen] = useState(false);
  // The address is read when the panel opens: the app rewrites it after the render that made the prop.
  const [seen, setSeen] = useState(() => sharedView(href));
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    // One Escape closes only the panel, not the story under it as well: the listener runs first (capture on the
    // window) and the key goes no further. A press outside the panel closes it too.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus(); } };
    const away = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', key, { capture: true });
    document.addEventListener('pointerdown', away);
    return () => { window.removeEventListener('keydown', key, { capture: true }); document.removeEventListener('pointerdown', away); };
  }, [open]);
  // One menu of the bar at a time, and a new place or story closes the panel of the old one.
  useExclusive('bar', 'share', open, () => setOpen(false));
  useEffect(() => { setOpen(false); }, [place, story?.id]);
  const close = () => { setOpen(false); button.current?.focus(); };
  return (
    <span ref={wrap} className="share-wrap share-panel-wrap">
      <button ref={button} type="button" className="chip" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => {
        const now = sharedView(typeof window !== 'undefined' ? window.location.href || href : href);
        setSeen(now);
        // On a phone the press opens the system's share sheet (a user gesture, as it needs); the panel stays the
        // fallback (a browser without it, a refusal other than the visitor closing the sheet) and the way to the embed
        // and the image
        if (!open) {
          const send = nativeShareFor(shareData({ href: now, lang, place, story, product: productLine(lang), base: import.meta.env.BASE_URL }));
          if (send) { send().catch((e: unknown) => { if ((e as { name?: string })?.name !== 'AbortError') setOpen(true); }); return; }
        }
        setOpen((o) => !o);
      }}>
        <Share2 size={13} strokeWidth={1.5} aria-hidden="true" /> {t.share}
      </button>
      {open && <Suspense fallback={null}><ShareBody id={`${id}-panel`} lang={lang} place={place} link={seen} storyLink={story && story.day > 0 ? storyShareUrl(seen, story.id, lang, import.meta.env.BASE_URL) : null} map={map} gate={gate} onClose={close} /></Suspense>}
    </span>
  );
}
