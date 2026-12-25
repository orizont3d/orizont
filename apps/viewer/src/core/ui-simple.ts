// It is the DEFAULT layout; the old one (the tool column, the side panels open) stays behind `?f=ui-vechi`. The clip
// and export pages (`export`, `cut`, `verify`, `glcensus`) keep the old one too, so nothing in a video changes. Pure
// state, no React.

/** The flag that brings the old layout back. */
export const OLD_UI_FLAG = 'ui-vechi';
const RENDER_PARAMS = ['export', 'cut', 'verify', 'glcensus'];

const flagsOf = (search: string) => new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((s) => s.trim().toLowerCase());

import { PUBLIC } from './public-build';

/** Whether this visit shows the simple interface: on unless the link asks for the old one or is a clip / export page. */
export function simpleUiOn(search: string = typeof location !== 'undefined' ? location.search : ''): boolean {
  const q = new URLSearchParams(search);
  if (RENDER_PARAMS.some((k) => q.has(k))) return false;
  return !flagsOf(search).includes(OLD_UI_FLAG);
}

/** The panels, in the strip's order (from what a visitor does first to what is rarer). */
export const PANEL_TABS = ['stories', 'layers', 'data', 'analyses', 'time'] as const;
export type PanelTab = (typeof PANEL_TABS)[number];
/** The tabs a build shows. The public build: Stories, Layers and Data; Analyses and Time stay out of it. The private
 *  build shows all five. */
export const tabsFor = (isPublic: boolean): readonly PanelTab[] => (isPublic ? ['stories', 'layers', 'data'] : PANEL_TABS);
export const SHOWN_TABS: readonly PanelTab[] = tabsFor(PUBLIC);

/** Stories opens on the left; the four others share the right side, one at a time. */
export const RIGHT_TABS: readonly PanelTab[] = ['layers', 'data', 'analyses', 'time'];

export const TAB_LABELS: Record<PanelTab, { en: string; ro: string }> = {
  stories: { en: 'Stories', ro: 'Povești' },
  layers: { en: 'Layers', ro: 'Straturi' },
  data: { en: 'Data', ro: 'Date' },
  analyses: { en: 'Analyses', ro: 'Analize' },
  time: { en: 'Time', ro: 'Timp' },
};

/** The panels' keys: Alt+Shift+1..5 in the strip's order. Not S / L / D / A / T (T is Tune, W A S D drive), not the
 *  travel modes' plain 1..4, and not plain Alt+1..5, which switches the browser's tabs in Chrome and Firefox on Linux. */
export const PANEL_KEYS: Record<PanelTab, string> = { stories: 'alt+shift+1', layers: 'alt+shift+2', data: 'alt+shift+3', analyses: 'alt+shift+4', time: 'alt+shift+5' };
/** The keys as written in a tooltip and in `aria-keyshortcuts` ("Alt+Shift+2"). */
export const panelKeyText = (id: PanelTab) => PANEL_KEYS[id].split('+').map((p) => (p.length === 1 ? p : p[0].toUpperCase() + p.slice(1))).join('+');

export interface PanelKeyEvent { key: string; code?: string; altKey: boolean; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; repeat?: boolean; defaultPrevented?: boolean; target?: unknown }
/** The panel a key press asks for, or null. Read from `code` (Alt and Shift change `key`: "!" on a US layout, "⁄"
 *  on a Mac), with `key` as the fallback; never while a field is being typed in, never on a held key. */
export function panelOfKey(e: PanelKeyEvent): PanelTab | null {
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented) return null;
  const el = e.target as { tagName?: string; isContentEditable?: boolean } | null;
  if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? '') || el.isContentEditable)) return null;
  const digit = e.code?.startsWith('Digit') ? e.code.slice(5) : e.code?.startsWith('Numpad') ? e.code.slice(6) : /^[1-5]$/.test(e.key) ? e.key : null;
  return SHOWN_TABS.find((id) => PANEL_KEYS[id].endsWith(`+${digit}`)) ?? null;
}

/** The key of a panel's open state in this browser's storage ('0' open, '1' closed). Not the old layout's `od-fold-*`
 *  keys: a panel opened there must not open here by itself. */
export const tabKey = (id: PanelTab) => `od-panel-${id}`;
export const TOUR_KEY = 'od-tour-done';

export interface OpenPanels { left: PanelTab | null; right: PanelTab | null }
export const CLOSED: OpenPanels = { left: null, right: null };

function storage(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }

/** The panels open at the start: the link first (`open=layers` or `open=stories,time`; a `story=` link opens Stories),
 *  then this browser's storage; with neither, everything closed (also when storage is off). The public build does not
 *  read the storage, so a new visit always starts with the map alone; inside a visit the list keeps its state from
 *  place to place (this module's own memory). */
export function initialPanels(search: string, store: Pick<Storage, 'getItem'> | null = PUBLIC ? null : storage()): OpenPanels {
  const q = new URLSearchParams(search);
  const link = q.get('open');
  const isTab = (s: string): s is PanelTab => (SHOWN_TABS as readonly string[]).includes(s);
  if (link !== null) {
    const ids = link.split(',').filter(isTab);
    return { left: ids.includes('stories') ? 'stories' : null, right: ids.find((s) => s !== 'stories') ?? null };
  }
  const read = (id: PanelTab) => { try { return SHOWN_TABS.includes(id) && store?.getItem(tabKey(id)) === '0'; } catch { return false; } };
  const out: OpenPanels = { left: read('stories') ? 'stories' : null, right: RIGHT_TABS.find(read) ?? null };
  // A link that asks for a story shows the list it belongs to (not written to storage).
  if (q.get('story') && !q.get('tour')) out.left = 'stories';
  return out;
}

/** The state after a click on a tab: the open one closes, another one opens (and closes its side's other one). */
export function toggled(open: OpenPanels, id: PanelTab, exclusive = false): OpenPanels {
  // a narrow screen shows one sheet at a time: the new one replaces whatever was open
  if (exclusive) return isOpen(open, id) ? CLOSED : { left: id === 'stories' ? id : null, right: id === 'stories' ? null : id };
  if (id === 'stories') return { ...open, left: open.left === 'stories' ? null : 'stories' };
  return { ...open, right: open.right === id ? null : id };
}

export const isOpen = (open: OpenPanels, id: PanelTab) => open.left === id || open.right === id;

/** The link's `open=` written from the state (dropped when everything is closed). */
export function writeOpen(search: string, open: OpenPanels): string {
  const q = new URLSearchParams(search);
  const ids = [open.left, open.right].filter(Boolean) as string[];
  if (ids.length) q.set('open', ids.join(',')); else q.delete('open');
  const s = q.toString().replace(/%2C/g, ',');
  return s ? `?${s}` : '';
}

// A tiny store (useSyncExternalStore): the tab strip in the top bar, the panels over the map, the tour and the tools
// menu read and change the same state.
let current: OpenPanels | null = null;
const listeners = new Set<() => void>();
export function getPanels(): OpenPanels {
  if (!current) current = initialPanels(typeof location !== 'undefined' ? location.search : '');
  return current;
}
export function subscribePanels(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Sets the state; `remember` (a visitor's click) writes it to storage and the link, a story's own opening does not. */
export function setPanels(next: OpenPanels, remember = true): void {
  current = next;
  if (remember) {
    const st = storage();
    for (const id of PANEL_TABS) { try { st?.setItem(tabKey(id), isOpen(next, id) ? '0' : '1'); } catch { /* storage off: the link still carries it */ } }
    try {
      const q = new URLSearchParams(window.location.search);
      // the link carries the panels only once it already says where it is (a plain visit keeps its plain address)
      if (q.toString()) window.history.replaceState(window.history.state, '', `${window.location.pathname}${writeOpen(window.location.search, next)}${window.location.hash}`);
    } catch { /* no history */ }
  }
  listeners.forEach((f) => f());
}
export const togglePanel = (id: PanelTab, exclusive = false) => { if (SHOWN_TABS.includes(id)) setPanels(toggled(getPanels(), id, exclusive)); };
export const openPanel = (id: PanelTab, remember = true) => { if (SHOWN_TABS.includes(id) && !isOpen(getPanels(), id)) setPanels(toggled(getPanels(), id), remember); };
export const closePanel = (id: PanelTab) => { if (isOpen(getPanels(), id)) setPanels(toggled(getPanels(), id)); };
/** For the tests: forget the module state. */
export function resetPanels(search?: string): void { current = search === undefined ? null : initialPanels(search); listeners.forEach((f) => f()); }

/** Whether the first-run tour was already seen (or skipped). Without storage, the memory of this page. */
let tourSeenHere = false;
export function tourDone(store: Pick<Storage, 'getItem'> | null = storage()): boolean {
  if (tourSeenHere) return true;
  try { return store?.getItem(TOUR_KEY) === '1'; } catch { return false; }
}
export function markTourDone(store: Pick<Storage, 'setItem'> | null = storage()): void {
  tourSeenHere = true;
  try { store?.setItem(TOUR_KEY, '1'); } catch { /* storage off: this page remembers it */ }
}
export function resetTourMemory(): void { tourSeenHere = false; }

export function tourMayAutostart(search: string): boolean {
  const q = new URLSearchParams(search);
  return !q.get('story') && !q.get('tour') && !q.has('ui') && q.get('p') !== '1' && !q.has('film');
}

// The tour can be started from anywhere (the "Start here" button, Tools > Settings & help).
const tourListeners = new Set<() => void>();
export const onTourRequest = (fn: () => void) => { tourListeners.add(fn); return () => { tourListeners.delete(fn); }; };
export const requestTour = () => tourListeners.forEach((f) => f());
