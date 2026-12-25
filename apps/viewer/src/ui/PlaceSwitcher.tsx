// The top bar's place switcher in the simple interface: the place's name as a disclosure button; it opens the place
// tree (ui/PlaceTree.tsx, country > region > place) and the "Map stories" link. Escape or a pick closes it and gives
// the focus back to the button. The menu is drawn in <body> (note 13, below). Picking a place never opens Stories.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { openPanel } from '../core/ui-simple';
import { PlaceTree } from './PlaceTree';
import { useExclusive } from './use-exclusive';
import type { Lang, Place } from '../core/types';

const T = { en: { label: (p: string) => `Place: ${p}. Change the place`, samples: 'Map stories' }, ro: { label: (p: string) => `Loc: ${p}. Schimbă locul`, samples: 'Povești pe hartă' } };

/** Where the open menu stands: under its button, inside the window (12 px margins), 300 px wide or the window's width on a
 *  phone; fixed, so nothing it is drawn in can clip it. */
export function menuPlace(btn: { left: number; bottom: number }, vw: number, vh: number): { left: number; top: number; width: number; maxHeight: number } {
  const width = Math.min(300, vw - 24);
  const left = Math.min(Math.max(12, btn.left), vw - width - 12);
  const top = btn.bottom + 4;
  return { left, top, width, maxHeight: Math.max(160, Math.min(vh * 0.7, vh - top - 12)) };
}

export function PlaceSwitcher({ lang, place, places, onPick }: { lang: Lang; place: Place; places: Place[]; onPick: (id: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<ReturnType<typeof menuPlace> | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); requestAnimationFrame(() => btn.current?.focus()); };
  // One menu of the bar at a time; a new place closes it
  useExclusive('bar', 'place', open, () => setOpen(false));
  useEffect(() => { setOpen(false); }, [place.id]);
  useEffect(() => {
    if (!open) return;
    const on = (e: PointerEvent) => { const el = e.target as Node; if (!pop.current?.contains(el) && !btn.current?.contains(el)) setOpen(false); };
    document.addEventListener('pointerdown', on);
    return () => document.removeEventListener('pointerdown', on);
  }, [open]);
  // The menu was clipped by the top bar's cell and seemed to sit under the story list. It is drawn in <body> (a
  // portal), fixed under its button, above every panel; the focus goes into it (the tree's current place, else its
  // first one, as the APG tree says); Escape, a click outside or a Tab out of it closes it.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => { const r = btn.current?.getBoundingClientRect(); if (r) setAt(menuPlace(r, window.innerWidth, window.innerHeight)); };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => pop.current?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"], [role="treeitem"], input, button')?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);
  const menu = (
    <div ref={pop} id={`${id}-pop`} className="place-switch-pop panel" hidden={!open} style={at ? { left: at.left, top: at.top, width: at.width, maxHeight: at.maxHeight } : undefined}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}
      onBlur={(e) => { const to = e.relatedTarget as Node | null; if (to && !pop.current?.contains(to) && !btn.current?.contains(to)) setOpen(false); }}>
      {open && <PlaceTree places={places} lang={lang} current={place.id} onPick={(pid) => { close(); if (pid !== place.id) onPick(pid); }} filterable={places.length > 1} />}
      <button type="button" className="text-button place-switch-sample" style={{ minHeight: 44 }} onClick={() => { close(); openPanel('stories'); }}>{T[lang].samples}</button>
    </div>
  );
  return (
    <span className="place-switch">
      <button ref={btn} type="button" className="place-switch-btn" aria-expanded={open} aria-controls={`${id}-pop`} aria-label={T[lang].label(place.name[lang])} onClick={() => setOpen((o) => !o)}>
        {place.name[lang]} <ChevronDown size={14} strokeWidth={1.5} aria-hidden="true" />
      </button>
      {typeof document !== 'undefined' ? createPortal(menu, document.body) : menu}
    </span>
  );
}
