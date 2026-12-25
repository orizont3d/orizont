// Escape, a click outside or the X close it and put the focus back in the header field; the answer stays on the map,
// with a small Clear beside the header. The panel is a non-modal dialog (no focus trap: the map stays usable),
// labelled; it stays mounted while closed (`hidden`) so the answer it owns keeps its layers on the map. The panel
// opens with its field over the header's field (the header's is hidden meanwhile), so the field the visitor clicked
// is the one that takes the typing, wider, its suggestions under it; both carry the same words. On a screen where the
// header's field is its magnifier alone (under 1200 px) the panel opens as before.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { simpleUiOn } from '../core/ui-simple';
import type { Lang } from '../core/types';

import { catalogPair } from '../i18n';
const T = catalogPair('searchPanel');

const SIMPLE_OPEN = { en: 'Search a place or ask a question', ro: 'Caută un loc sau pune o întrebare' } as const;
/** The words of the header's field, also the panel field's label and placeholder (one field, one name). */
export const searchFieldText = (lang: Lang): string => (simpleUiOn() ? SIMPLE_OPEN[lang] : T[lang].open);

interface Box { left: number; top: number; width: number; height: number }
/** Where the panel stands, in the window's pixels. `tr` the header field's box (null: not on the page), `hudBottom` the
 *  header's bottom, `vw` the window's width, `pad` the panel's own padding and border before its field. Over the field
 *  (its left and top edges on the field's) when the field shows its words; else under the header, its right edge on
 *  the field's, as before. */
export function panelSpot(tr: Box | null, hudBottom: number, vw: number, pad: { left: number; top: number; right: number }): { top: number; left: number; width: number; over: boolean } {
  const gap = 12;
  const width = Math.min(720, vw - 2 * gap);
  // the magnifier alone (a square button) is not a field to stand on
  const isField = !!tr && tr.width > 2 * tr.height;
  if (!tr || !isField) {
    const right = tr ? tr.left + tr.width : vw - gap;
    return { top: hudBottom + 6, left: Math.max(gap, Math.min(right - width, vw - gap - width)), width, over: false };
  }
  // as wide as the header's field (its own padding and border around it) when that is wider than the panel: the
  // field the visitor clicked keeps its place and size, the suggestions drop down under it
  const w = Math.min(vw - 2 * gap, Math.max(width, Math.round(tr.width + pad.left + pad.right)));
  const left = Math.max(gap, Math.min(tr.left - pad.left, vw - gap - w));
  return { top: Math.max(0, tr.top - pad.top), left, width: w, over: true };
}

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');

/** The header's short field: a button that looks like a field, opens the panel (a printable key opens it with that
 *  key as the first letter typed). */
export function SearchTrigger({ lang, onOpen, text, expanded }: { lang: Lang; onOpen: (first?: string) => void; text?: string; /** The panel is open (its field stands over this one). */ expanded?: boolean }) {
  const t = T[lang];
  // the simple interface (core/ui-simple.ts) says what the one box does: places, streets and questions
  const open = searchFieldText(lang);
  return (
    <button type="button" className="search-trigger" aria-haspopup="dialog" aria-expanded={expanded === undefined ? undefined : expanded} aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
      onClick={() => onOpen()}
      onKeyDown={(e) => { if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); onOpen(e.key); } }}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      <span className="search-trigger-text">{text || open}</span>
      <kbd className="mono">{mac ? '⌘K' : t.key}</kbd>
    </button>
  );
}

/** ⌘K / Ctrl+K anywhere opens the panel (not while another text field has the focus, where Ctrl+K may be its own). */
export function useSearchShortcut(onOpen: () => void) {
  const cb = useRef(onOpen);
  useEffect(() => { cb.current = onOpen; });
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      e.preventDefault();
      cb.current();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
}

export function SearchPanel({ lang, open, onClose, field, answer, after }: { lang: Lang; open: boolean; onClose: () => void; field: ReactNode; answer: ReactNode; /** Below the answer: the command results. */ after?: ReactNode }) {
  const t = T[lang];
  const root = useRef<HTMLDivElement>(null);
  // Placed on the page (a portal: the header's backdrop blur would otherwise be its containing block): its field over
  // the header's (panelSpot), moved left or narrowed to stay inside the window; under the header when the header's
  // field is its magnifier alone; on a phone the CSS makes it a sheet from the bottom.
  const [pos, setPos] = useState<ReturnType<typeof panelSpot> | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const tr = document.querySelector<HTMLElement>('.search-trigger')?.getBoundingClientRect();
      const hud = document.querySelector<HTMLElement>('.top-hud')?.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      // the panel's padding and border before its field, so the two fields' edges meet
      const cs = root.current ? getComputedStyle(root.current) : null;
      const px = (v: string | undefined) => (v ? parseFloat(v) || 0 : 0);
      const pad = { left: px(cs?.paddingLeft) + px(cs?.borderLeftWidth), top: px(cs?.paddingTop) + px(cs?.borderTopWidth), right: px(cs?.paddingRight) + px(cs?.borderRightWidth) };
      const spot = panelSpot(tr ? { left: tr.left, top: tr.top, width: tr.width, height: tr.height } : null, hud?.bottom ?? 56, vw, pad);
      setPos(spot);
      // the header's field under the panel's is hidden while the panel stands on it (a see-through panel showed both)
      document.querySelector<HTMLElement>('.search-trigger')?.toggleAttribute('data-covered', spot.over);
    };
    place();
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('resize', place); document.querySelector<HTMLElement>('.search-trigger')?.removeAttribute('data-covered'); };
  }, [open]);
  // On open: the focus into the big field (its caret at the end).
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const el = root.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('.search-panel-field input, .search-panel-field textarea');
      if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch { /* not a text field */ } }
    });
    return () => cancelAnimationFrame(id);
  }, [open]);
  // A click outside (not on the header's trigger, which toggles by itself) closes it.
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => {
      const n = e.target as Node | null;
      if (!n || root.current?.contains(n) || (n instanceof Element && n.closest('.search-trigger'))) return;
      onClose();
    };
    document.addEventListener('pointerdown', h, true);
    return () => document.removeEventListener('pointerdown', h, true);
  }, [open, onClose]);
  return (
    createPortal(<div ref={root} className={`panel search-panel${pos?.over ? ' is-over' : ''}`} role="dialog" aria-modal="false" aria-label={t.panel} hidden={!open}
      style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: `calc(100vh - ${pos.top + 12}px)` } : undefined}
      // Escape closes the panel once the field's own list is closed (the field handles its first Escape and stops it).
      onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } }}>
      <div className="search-panel-head">
        <div className="search-panel-field">{field}</div>
        <button type="button" className="search-panel-close" aria-label={t.close} onClick={onClose}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </div>
      {answer}
      {after}
    </div>, document.body)
  );
}

/** The answer's small Clear, beside the header, while the panel is closed and an answer is on the map. */
export function SearchClear({ lang, onClear }: { lang: Lang; onClear: () => void }) {
  return <button type="button" className="chip search-clear" onClick={onClear}>{T[lang].clear}</button>;
}

/** The text the panel keeps clear on the map (its rectangle in the map's pixels), or null when closed. */
export function panelPadding(map: HTMLElement | null): { top: number; right: number; bottom: number; left: number } {
  const base = { top: 60, right: 60, bottom: 60, left: 60 };
  const p = document.querySelector<HTMLElement>('.search-panel:not([hidden])');
  if (!p || !map) return base;
  const r = p.getBoundingClientRect(), m = map.getBoundingClientRect();
  if (r.width >= m.width * 0.9) return { ...base, top: Math.max(base.top, r.bottom - m.top + 20) };
  const leftGap = r.left - m.left, rightGap = m.right - r.right;
  return rightGap < leftGap ? { ...base, right: Math.max(base.right, m.right - r.left + 20) } : { ...base, left: Math.max(base.left, r.right - m.left + 20) };
}
