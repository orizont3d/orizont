//                       with ?f=text12): the scale bar, the tech line and "Start here" stand above it.
//   --od-hud-h          the top bar (two rows on a phone): the map stage starts under it, so nothing in the stage (and no
//                       focus ring) hides behind it.
//   --od-start-foot-h   the start's globe credit and signature, up from the stage's bottom edge: the start card on a
//                       the tech line, which stood 136 px from the scale's left whatever its text): the tech line starts
//                       after it. The bar's box is as long as the distance it stands for (MapLibre sets its width) and its
//                       text ("10 m", then " at center · relief x1.3" from data-note) runs past it on one line: the
//                       text's own extent is measured (scrollWidth), again when the text or the note change.
// No layout loop: none of the measured elements is placed by a variable written here.
import { useEffect } from 'react';

export const INSETS = {
  '--od-attrib-h': '.map-stage .maplibregl-ctrl-attrib',
  '--od-hud-h': '.top-hud',
} as const;
const FOOT = ['.sg-credit', '.sg-signature'];
/** Widths, as the heights above. */
export const WIDTHS = { '--od-scale-w': '.map-stage .maplibregl-ctrl-scale' } as const;
const WATCHED = [...Object.values(INSETS), ...FOOT, ...Object.values(WIDTHS)];

/** An element's width with what runs past its box on its line (the scale's text past its bar). */
export function widthOf(el: Element | null): number {
  if (!el) return 0;
  return Math.max(el.getBoundingClientRect().width, (el as HTMLElement).scrollWidth || 0);
}

/** The variables' values in px (0 for an element absent or not shown). */
export function measureInsets(doc: Document): Record<string, number> {
  const height = (sel: string) => doc.querySelector(sel)?.getBoundingClientRect().height ?? 0;
  const out: Record<string, number> = {};
  for (const [name, sel] of Object.entries(INSETS)) out[name] = Math.ceil(height(sel));
  for (const [name, sel] of Object.entries(WIDTHS)) out[name] = Math.ceil(widthOf(doc.querySelector(sel)));
  const stage = doc.querySelector('.map-stage')?.getBoundingClientRect();
  const tops = FOOT.map((s) => doc.querySelector(s)?.getBoundingClientRect()).filter((r): r is DOMRect => !!r && r.height > 0);
  out['--od-start-foot-h'] = stage && tops.length ? Math.max(0, Math.ceil(stage.bottom - Math.min(...tops.map((r) => r.top)))) : 0;
  return out;
}

/** Writes the measured values on `root` (only the ones that changed). */
export function applyInsets(doc: Document, root: HTMLElement = doc.documentElement): void {
  for (const [name, v] of Object.entries(measureInsets(doc))) {
    const next = `${v}px`;
    if (root.style.getPropertyValue(name) !== next) root.style.setProperty(name, next);
  }
}

const relevant = (n: Node) => n instanceof Element && WATCHED.some((s) => n.matches(s) || !!n.querySelector(s));

/** Keeps the variables current: on a resize of the watched elements or the window, and when one of them comes or goes.
 *  Returns the stop. */
export function watchInsets(doc: Document = document): () => void {
  const win = doc.defaultView;
  let frame = 0;
  const seen = new Set<Element>();
  const texts = new Set<Element>();
  const ro = win && 'ResizeObserver' in win ? new win.ResizeObserver(() => schedule()) : null;
  // the scale's text changes with the zoom and the relief without its box always changing size: watched as text
  const text = win && 'MutationObserver' in win ? new win.MutationObserver(() => schedule()) : null;
  const run = () => {
    frame = 0;
    applyInsets(doc);
    for (const s of WATCHED) { const e = doc.querySelector(s); if (e && !seen.has(e)) { seen.add(e); ro?.observe(e); } }
    for (const s of Object.values(WIDTHS)) {
      const e = doc.querySelector(s);
      if (e && !texts.has(e)) { texts.add(e); text?.observe(e, { attributes: true, attributeFilter: ['data-note', 'style'], childList: true, characterData: true, subtree: true }); }
    }
  };
  function schedule() { if (!frame) frame = win?.requestAnimationFrame ? win.requestAnimationFrame(run) : (run(), 0); }
  const mo = win && 'MutationObserver' in win ? new win.MutationObserver((list) => {
    if (list.some((m) => [...m.addedNodes, ...m.removedNodes].some(relevant))) schedule();
  }) : null;
  mo?.observe(doc.body, { childList: true, subtree: true });
  win?.addEventListener('resize', schedule);
  run();
  return () => { if (frame) win?.cancelAnimationFrame(frame); ro?.disconnect(); mo?.disconnect(); text?.disconnect(); win?.removeEventListener('resize', schedule); };
}

/** The app's hook: watches for the page's life. */
export function useChromeInsets(): void {
  useEffect(() => watchInsets(document), []);
}
