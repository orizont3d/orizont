// The side panels folded to a narrow bar: the state of each panel (its id from core/panel-layout.ts) is in the link
// (`?fold=stories,layers`, `none` for all open, so a shared view opens as it was) and in this browser's storage (try
// / catch: storage may be off), the link first. With neither, a narrow screen starts folded and a wide one follows
// the panel's `openByDefault`.
export const foldKey = (id: string) => `od-fold-${id}`;

/** The panel ids the link folds, or null when it says nothing (no `fold` parameter). `fold=none` says: all open. */
export function parseFold(search: string): string[] | null {
  const v = new URLSearchParams(search).get('fold');
  if (v === null) return null;
  return v.split(',').filter((s) => s !== 'none' && /^[a-z][a-z0-9-]*$/.test(s));
}

/** The search string with the folded panels written (the default state: the parameter goes). */
export function writeFold(search: string, folded: string[], defaults: string[]): string {
  const q = new URLSearchParams(search);
  const same = folded.length === defaults.length && folded.every((s) => defaults.includes(s));
  if (same) q.delete('fold'); else q.set('fold', folded.length ? folded.join(',') : 'none');
  const s = q.toString().replace(/%2C/g, ',');
  return s ? `?${s}` : '';
}

/** Whether panel `id` starts folded: the link, then storage, then the screen / the panel's own default. */
export function startsFolded(id: string, search: string, narrow: boolean, storage: Pick<Storage, 'getItem'> | null, openByDefault = true): boolean {
  const link = parseFold(search);
  if (link) return link.includes(id);
  try { const v = storage?.getItem(foldKey(id)); if (v === '1') return true; if (v === '0') return false; } catch { /* storage off */ }
  return narrow || !openByDefault;
}

// The folded bar: behind `?f=panouri-pliabile`, and on with the regrouped panels whose layout it belongs to;
// without either flag the fold stays the chip above, unchanged.
export const FOLD_BAR_FLAG = 'panouri-pliabile';
export function foldBarOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).some((s) => { const f = s.trim().toLowerCase(); return f === FOLD_BAR_FLAG || f === 'panouri-noi'; });
}

/** The class on <html> while a side's panel is folded: the controls beside that panel move up to the bar, without
 *  every one of them knowing about the fold. */
export const foldedSideClass = (side: 'left' | 'right') => `od-fold-${side}`;

/** The bar's width: the 44 px target. */
export const FOLD_BAR_W = 44;

/** The open right panel's button sat on the rail (the "Data" button cut to "D"). With the bar, a lane of the button's
 *  width plus 8 px is kept free between the panel and the rail: the rail and the tool column move left by it, so the
 *  button (4 px off the panel, 44 px wide) can never touch a rail button at any height or width. */
export const FOLD_LANE = FOLD_BAR_W + 8;
/** The breakpoints' column sizes (index.css): what the lane is checked against. */
export const COLUMN_AT: Record<number, { inspector: number; gutter: number; space3: number }> = {
  1280: { inspector: 320, gutter: 16, space3: 12 },
  1920: { inspector: 360, gutter: 24, space3: 12 },
  2560: { inspector: 420, gutter: 24, space3: 12 },
};
/** The open right fold button and the rail's right edge, as distances from the viewport's right edge (px). */
export function rightLane(c: { inspector: number; gutter: number; space3: number }) {
  const button = { near: c.gutter + c.inspector + 4, far: c.gutter + c.inspector + 4 + FOLD_BAR_W };
  const rail = { near: c.inspector + c.gutter + c.space3 + FOLD_LANE };
  return { button, rail };
}

/** The bar's stylesheet, installed once as a style element when the flag is on (the entry stylesheet is at its
 *  budget). No transition and no animation anywhere: nothing moves, so reduced motion has nothing to stop. Map only
 *  (Ctrl+\) and the photo mode hide the bar and the button with the panels. */
export function foldBarCss(): string {
  const w = `${FOLD_BAR_W}px`;
  const beside = `calc(var(--gutter) + ${w} + var(--space-3))`;
  return [
    `.panel-fold-bar { position: absolute; z-index: 17; top: var(--gutter); width: ${w}; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 0 0 12px; box-sizing: border-box; background: var(--surface-panel); border: 1px solid var(--border-default); border-radius: var(--panel-radius, var(--radius-md)); color: var(--text-secondary); }`,
    `.panel-fold-bar.side-left { left: var(--gutter); bottom: calc(max(var(--gutter), 24px) + var(--od-attrib-h, 22px)); }`,
    `.panel-fold-bar.side-right { right: var(--gutter); bottom: calc(var(--time-h, 76px) + var(--gutter) + var(--space-3)); }`,
    `.panel-fold-bar .panel-fold-btn { position: static !important; width: ${w}; min-width: ${w}; height: ${w}; border: 0; border-radius: inherit; }`,
    `.panel-fold-name { writing-mode: vertical-rl; font-size: 12px; letter-spacing: 0.04em; overflow: hidden; }`,
    `.panel-fold-bar.side-left .panel-fold-name { transform: rotate(180deg); }`,
    `html.${foldedSideClass('right')} .app-shell:not(.is-narrow) .tool-column, html.${foldedSideClass('right')} .app-shell:not(.is-narrow) .od-panels { right: ${beside}; }`,
    `html.${foldedSideClass('right')} .app-shell:not(.is-narrow) { --weather-right: calc(${beside} + 52px); }`,
    // the lane for the open right panel's button (FOLD_LANE): the rail, the tool column and the weather card step left
    `html:not(.${foldedSideClass('right')}) .app-shell:not(.is-narrow):not(.layers-hidden) .tool-column, html:not(.${foldedSideClass('right')}) .app-shell:not(.is-narrow):not(.layers-hidden) .od-panels { right: calc(var(--inspector-width) + var(--gutter) + var(--space-3) + ${FOLD_LANE}px); }`,
    `html:not(.${foldedSideClass('right')}) .app-shell:not(.is-narrow):not(.is-home):not(.is-photo):not(.layers-hidden) { --weather-right: calc(var(--inspector-width) + var(--gutter) + var(--space-3) + 52px + ${FOLD_LANE}px); }`,
    `html.od-map-only .panel-fold-bar, .app-shell.is-photo .panel-fold-bar { display: none !important; }`,
  ].join('\n');
}

export function installFoldBar(doc: Document = document): void {
  if (doc.getElementById('od-fold-bar-css')) return;
  const el = doc.createElement('style');
  el.id = 'od-fold-bar-css';
  el.textContent = foldBarCss();
  doc.head.appendChild(el);
}
