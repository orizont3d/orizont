// Story's surface: the Video's frame drawn in parts. What belongs to the map is drawn on the map; each panel is drawn by
// the same code into its own canvas in the step's reading card; the words the card writes as text are taken as words.
// A panel's place in the card is measured once over its whole step, so nothing moves or changes size while it plays.
import type { Format } from '../../core/series-cards';
import { homeOf, type ElementId } from '../../core/step-elements';
import { boxUnion, inkOf, type InkBox } from './ink-of';
import type { FrameSurface } from './record-cards';
import type { Ctx } from './step-at-time';

/** The frames a panel may be drawn from, the clip's own sizes: the text sizes are the clip's. */
export const DOCK_FRAMES: Record<Format, [number, number]> = { '16x9': [1920, 1080], '1x1': [1080, 1080], '4x5': [1080, 1350], '9x16': [1080, 1920] };
/** The moments of a step a panel is measured at. */
export const DOCK_SAMPLES = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95] as const;
/** A panel leaves the Video's frame at the end of its step; in the card it stays as it was before it left. */
export const DOCK_LAST = 0.95;

export interface Dock { format: Format; box: InkBox; /** The least text in it, in frame px. */ px: number; words: string[] }
type Seen = Map<ElementId, Dock>;

/** The map's part of the frame. */
export const mapSurface: FrameSurface = { draw: (id, on, draw) => (homeOf(id) === 'map' ? draw(on) : undefined) };

/** What a frame of `format` puts in the card (`card`, `text`), added to what the frames before it put there. */
export function measureInto(seen: Seen, format: Format, shown: (id: ElementId) => boolean): FrameSurface {
  return { draw(id, on, draw) {
    const home = homeOf(id);
    if ((home !== 'card' && home !== 'text') || !shown(id)) return undefined;
    let out: ReturnType<typeof draw> | undefined;
    const ink = inkOf(on, (g) => { out = draw(g); });
    if (!ink.box) return out;
    const was = seen.get(id);
    seen.set(id, { format, box: boxUnion(was?.box ?? null, ink.box)!, px: Math.min(was?.px ?? Infinity, ...ink.words.map((w) => w.px)), words: ink.words.length ? ink.words.map((w) => w.text) : was?.words ?? [] });
    return out;
  } };
}

/** How large a panel is drawn in a card `cardW` wide, at most `maxH` high: its text at a reading size where it fits,
 *  never wider than the card. Its text's size there, in CSS px. */
export const READ_PX = 15;
export function dockScale(d: Pick<Dock, 'box' | 'px'>, cardW: number, maxH: number): { scale: number; px: number } {
  const fit = Math.min(cardW / Math.max(1, d.box.w), maxH / Math.max(1, d.box.h));
  const scale = Math.min(fit, Number.isFinite(d.px) ? READ_PX / d.px : 1);
  return { scale, px: (Number.isFinite(d.px) ? d.px : READ_PX) * scale };
}
/** Of a panel's frames, the one whose text reads largest in the card; the window's own (the first) on a tie. */
export function bestDock(docks: (Dock | undefined)[], cardW: number, maxH: number): Dock | null {
  let best: Dock | null = null, px = 0;
  for (const d of docks) if (d) { const k = dockScale(d, cardW, maxH).px; if (k > px + 0.25) { best = d; px = k; } }
  return best;
}

/** Draws each panel into its canvas (`into`: its context, already placed on the panel's box), and gives the words of the
 *  card's text elements. */
export function dockSurface(into: (id: ElementId) => Ctx | null, words: (id: ElementId, w: string[]) => void): FrameSurface {
  return { draw(id, on, draw) {
    const home = homeOf(id);
    if (home === 'text') { let out: ReturnType<typeof draw> | undefined; const ink = inkOf(on, (g) => { out = draw(g); }); words(id, ink.words.map((w) => w.text)); return out; }
    if (home !== 'card') return undefined;
    const g = into(id); if (!g) return undefined;
    g.save(); try { return draw(g); } finally { g.restore(); }
  } };
}
