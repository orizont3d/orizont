// A side panel that folds to a narrow bar: the button carries aria-expanded and aria-controls, and the panel is hidden
// (not removed) when folded. No animation at all, so nothing to switch off under reduced motion. The state:
// core/panel-fold.ts (link, storage, screen). The button is plain inline styles (the entry stylesheet is at its
// budget); focus uses the app's global ring. Without a flag: the chip at the panel's edge. With `?f=panouri-pliabile`:
// the folded panel leaves a 44 px bar along its side with the button on top and the panel's name written down it; the
// button keeps one element across both states, so the focus stays on it; the labels say the side ("Collapse the left
// panel"); the controls beside a folded right panel move up to its bar (a class on <html>); the map is not resized
// (the panels float over it, so its camera cannot jump), and `od:relayout` tells the start globe to re-centre.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { FOLD_BAR_W, foldBarOn, foldKey, foldedSideClass, installFoldBar, startsFolded, writeFold } from '../core/panel-fold';
import { PANELS, defaultFolded, type PanelConfig } from '../core/panel-layout';
import type { Lang } from '../core/types';
import { media } from '../core/breakpoints';

const WORDS = {
  en: { hide: 'Hide', show: 'Show', collapse: (s: string) => `Collapse the ${s} panel`, expand: (s: string) => `Expand the ${s} panel`, left: 'left', right: 'right' },
  ro: { hide: 'Ascunde', show: 'Arată', collapse: (s: string) => `Strânge panoul din ${s}`, expand: (s: string) => `Deschide panoul din ${s}`, left: 'stânga', right: 'dreapta' },
};
const narrowNow = () => typeof window !== 'undefined' && !!window.matchMedia?.(media('--below-large')).matches;
function safeStorage(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }
const searchNow = () => (typeof window !== 'undefined' ? window.location.search : '');

/** The button's name: the side with the bar, the panel's name without it. */
function foldLabel(panel: PanelConfig, lang: Lang, folded: boolean, bar: boolean): string {
  const w = WORDS[lang];
  if (bar) return folded ? w.expand(w[panel.side]) : w.collapse(w[panel.side]);
  return `${folded ? w.show : w.hide} ${panel.name[lang]}`;
}

export function PanelFold({ panel, lang, list = PANELS, children }: { panel: PanelConfig; lang: Lang; list?: PanelConfig[]; children: ReactNode }) {
  const id = useId();
  const [bar] = useState(() => foldBarOn(searchNow()));
  const [folded, setFolded] = useState(() => startsFolded(panel.id, searchNow(), narrowNow(), safeStorage(), panel.openByDefault));
  const content = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const side = panel.side;
  useEffect(() => { if (bar && panel.foldable) installFoldBar(); }, [bar, panel.foldable]);
  // The neighbours of a folded side move to its bar (only with the bar, only while this panel is mounted).
  useEffect(() => {
    if (!bar || !panel.foldable) return;
    const cls = foldedSideClass(side);
    document.documentElement.classList.toggle(cls, folded);
    return () => document.documentElement.classList.remove(cls);
  }, [bar, panel.foldable, side, folded]);
  const toggle = () => {
    const next = !folded;
    // A panel folded with the focus inside it would drop the focus on <body>: it goes to the button instead.
    if (next && content.current?.contains(document.activeElement)) button.current?.focus();
    setFolded(next);
    try { localStorage.setItem(foldKey(panel.id), next ? '1' : '0'); } catch { /* storage off: the link still carries it */ }
    try {
      const search = window.location.search;
      // Every other foldable panel keeps the state it has (its link or its storage), this one takes the new one.
      const folds = list.filter((p) => p.foldable && (p.id === panel.id ? next : startsFolded(p.id, search, narrowNow(), safeStorage(), p.openByDefault))).map((p) => p.id);
      window.history.replaceState(null, '', `${window.location.pathname}${writeFold(search, folds, defaultFolded(list))}${window.location.hash}`);
    } catch { /* no history: nothing to write */ }
    if (bar) window.setTimeout(() => window.dispatchEvent(new Event('od:relayout')), 0);
  };
  if (!panel.foldable) return <>{children}</>;
  const Icon = (side === 'left') === folded ? ChevronRight : ChevronLeft;
  const label = foldLabel(panel, lang, folded, bar);
  // Beside the panel when open, in the corner (chip) or on its bar (flag) when folded; a side's panels stack by `order`.
  const edge = folded ? 'var(--gutter)' : `calc(var(--gutter) + var(${side === 'left' ? '--rail-width' : '--inspector-width'}) + 4px)`;
  const size = bar ? { minWidth: FOLD_BAR_W, minHeight: FOLD_BAR_W } : { minWidth: 24, minHeight: 56 };
  const btn = (
    <button ref={button} type="button" className="chip panel-fold-btn" aria-expanded={!folded} aria-controls={id} aria-label={label} title={label} onClick={toggle}
      style={{ position: 'absolute', top: `calc(50% + ${panel.order * 64}px)`, [side]: edge, zIndex: 17, ...size, padding: '0 4px', justifyContent: 'center', background: 'var(--surface-panel)' }}>
      <Icon size={bar ? 16 : 14} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
  return (
    <>
      <div ref={content} id={id} hidden={folded} style={{ display: folded ? 'none' : 'contents' }}>{children}</div>
      {bar ? (
        // One wrapper in both states (its class changes, not its element), so the button is never re-mounted.
        <div className={folded ? `panel-fold-bar side-${side}` : 'panel-fold-edge'} style={folded ? undefined : { display: 'contents' }}>
          {btn}
          {folded && <span className="panel-fold-name" aria-hidden="true">{panel.title[lang]}</span>}
        </div>
      ) : btn}
    </>
  );
}
