// How far down an open right panel reaches (ui/SimplePanels.tsx toggles `is-right-open` with it: the map's controls
// then step left of the panel). The column and its parts count too.

/** The parts of an open right panel that stand outside its own box: Layers' column and what it holds. */
export const RIGHT_PARTS = '.od-right-col, .od-right-col > *';

/** The lowest bottom edge (window px) of an open right panel: its own box or a visible part outside it. */
export function rightPanelBottom(panel: HTMLElement): number {
  let bottom = panel.getBoundingClientRect().bottom;
  panel.querySelectorAll<HTMLElement>(RIGHT_PARTS).forEach((el) => {
    if (el.closest('[hidden]')) return;
    const r = el.getBoundingClientRect();
    if (r.width && r.height) bottom = Math.max(bottom, r.bottom);
  });
  return bottom;
}
