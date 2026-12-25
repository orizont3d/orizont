// Two moments that point at part of the network, on the clip's clock.
// - `stops`: with "At every dot, someone is waiting" every stop lights up (over `in` seconds from `at`) and stays lit
//   while the line is on screen: to the step's end and the next step's first `out` seconds, going out with the line
//   (lit until the line leaves, not a 1.3 s pulse); under reduced motion lit at once, out at once.
// - `mode`: with "Manastur: the green trolleybuses climb the hill" one mode's lines come forward (wider, a glow) and
// the others step back, over `in` seconds from `at`; during the next step's first `out` seconds (the flight away)
// every line goes back to its own look, evenly. Not in `fx`: a step's fx is its look, and a change there would
// rebuild the map at the step. The clip drives it frame by frame (ui/ClipPreview, ui/VideoExport); the map follows
// (map/line-focus.ts). The live map, without a clip, shows neither.
import type { Story } from './stories';
import type { Lang } from './types';

export interface StepFocus {
  stops?: { at: number; in: number; out: number };
  mode?: { name: string; at: number; in: number; out: number };
  /** One cell outlined (its ring, [lng, lat] corners) from `at` to `to` seconds into the step, faded in
   *  and out over FADE_CELL. */
  cell?: { at: number; to: number; ring: [number, number][] };
  /** A neighbourhood in the spot (its outline, a soft glow, the map outside dimmed)
   *  from `at` to `to` seconds into the step, faded in and out over FADE_AREA. */
  area?: { at: number; to: number; ring: [number, number][]; /** How much the map outside darkens (0.35 by default; 0 none). */ dim?: number; /** The area's cells after 2000 hatched. */ hatch?: boolean };
  /** When each of the three rings (to 1975, 2000, 2020) comes in, seconds into the
   *  step (-1 there from the start, null not shown), faded in with its outline drawn over FADE_RING; `hide`: when
   *  they all go and the cells take their place (map/growth-rings.ts, map/hectare-rise.ts). */
  rings?: { show: (number | null)[]; hide?: number; /** False = the fills only, no white outlines. */ lines?: boolean };
  /** Neighbourhoods outlined one after another, each from `at`
   *  seconds into the step (to `to`, else the step's end), drawn over DRAW_AREA as a soft glow (approximate units, never
   *  a sharp boundary); `lit`: the one the chart lights now is the brightest, the others stay softer. */
  outlines?: { at: number; to?: number; /** The circle round the unit's OSM place point (where, not its limit); none = only its label / note. */ ring?: [number, number][]; name?: string; colour?: string; /** The point the unit's numbers sit under (its name's place on the map, [lng, lat]); the map writes the comparison's two shares there. */ label?: [number, number]; /** A short explanation written on the map at `label` (in place of the shares). */ note?: Record<Lang, string> }[];
  reach?: Reach;
}
/** The focus at one frame: the stops' pulse 0..1 and one mode's weight 0..1 (null: none). */
/** The stops near a neighbourhood with a circle of
 *  `radius` m each (a straight line, no slope: the table's measure), its new hectares beyond them lit (`far`, each cell's
 *  four corners, lit from `farAt`), and a dashed line from a stop up to one of them (`line`) drawn over LINE_DRAW with
 *  its numbers at its end (`text`). All from the pipeline's data; the story holds the geometry as it holds the outlines. */
export interface Reach { at: number; to?: number; stops: [number, number][]; radius: number; far: [number, number][][]; farAt: number; colour: string; /** The first of `far` (the line's hectare) lit alone at `heroAt`, the others from `farAt` in a ripple outward from it over `ripple` s. */ heroAt?: number; ripple?: number; line?: { at: number; from: [number, number]; to: [number, number]; text?: Record<Lang, string> } }
export const LINE_DRAW = 1.2;
/** The reach as drawn now: its weight, the far cells' weight and halo (1 lit, fading to 0), how much of the line is
 *  drawn and its text's weight. */
export interface ReachNow { o: number; stops: [number, number][]; radius: number; far: [number, number][][]; farO: number; halo: number; /** Each far hectare's own weight and halo now (the hero first, the ripple). */ cells: { o: number; h: number }[]; colour: string; line?: { from: [number, number]; to: [number, number]; draw: number; text?: string; textO: number } }

export interface FocusNow { stops: number; mode: string | null; k: number; /** The outlined cell's weight 0..1 and its ring. */ cell?: number; ring?: [number, number][]; /** The neighbourhood in the spot: its weight, outline and the darkening outside. */ area?: number; areaRing?: [number, number][]; areaDim?: number; areaHatch?: boolean; /** How much of the outline is drawn (0..1), over DRAW_AREA from its start. */ areaDraw?: number; /** The rings' opacity and how much of each outline is drawn; the cells' weight under them. */ rings?: { o: number[]; d: number[]; lines?: boolean }; cells?: number; /** The outlined neighbourhoods: weight, how much is drawn, whether the newest. */ outlines?: { ring?: [number, number][]; o: number; draw: number; newest: boolean; colour?: string; name?: string; label?: [number, number]; note?: string }[]; reach?: ReachNow }
export const DRAW_AREA = 1.0;
export const FADE_RING = 1.0;
export const FADE_AREA = 0.6;
export const FADE_CELL = 0.4;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** The focus at t seconds into the clip (the steps' durations as the clip runs them). */
export function focusAt(s: Story, t: number, still = false, lang: Lang = 'en'): FocusNow | null {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const d = s.steps[i].duration;
    if (t < start + d || i === s.steps.length - 1) {
      const u = t - start, f = s.steps[i].spotlight, prev = s.steps[i - 1]?.spotlight;
      let stops = 0, mode: string | null = null, k = 0;
      if (f?.stops && u >= f.stops.at) stops = still ? 1 : smooth((u - f.stops.at) / f.stops.in);
      else if (prev?.stops && prev.stops.out > 0 && u < prev.stops.out) stops = still ? 1 : 1 - smooth(u / prev.stops.out);
      if (f?.mode && u >= f.mode.at) { mode = f.mode.name; k = still ? 1 : smooth((u - f.mode.at) / f.mode.in); }
      else if (prev?.mode && prev.mode.out > 0 && u < prev.mode.out) { mode = prev.mode.name; k = still ? 0 : 1 - smooth(u / prev.mode.out); }
      let cell = 0;
      if (f?.cell && u >= f.cell.at && u < f.cell.to) cell = still ? 1 : Math.min(1, (u - f.cell.at) / FADE_CELL, (f.cell.to - u) / FADE_CELL);
      // The spot carries on over steps that all have it (no fade at their seams), its
      // darkening eased from the step before's to this one's over FADE_AREA.
      let area = 0, areaDim = 0;
      const next = s.steps[i + 1]?.spotlight?.area;
      if (f?.area && u >= f.area.at && u < f.area.to) {
        const fadeIn = prev?.area && f.area.at <= 0 ? 1 : (u - f.area.at) / FADE_AREA;
        const fadeOut = next && next.at <= 0 && f.area.to >= d - 1e-6 ? 1 : (f.area.to - u) / FADE_AREA;
        area = still ? 1 : Math.max(0, Math.min(1, fadeIn, fadeOut));
        const dim = f.area.dim ?? 0.35, was = prev?.area && f.area.at <= 0 ? (prev.area.dim ?? 0.35) : dim;
        areaDim = still ? dim : was + (dim - was) * Math.min(1, Math.max(0, u / FADE_AREA));
      }
      // The rings: each from its time (-1: from the start, faded in only if the step before did not show it), out
      // with `hide`; the cells come in as they go.
      let rings: { o: number[]; d: number[]; lines?: boolean } | undefined, cells: number | undefined;
      if (f?.rings) {
        const before = prev?.rings?.show ?? [];
        const out = f.rings.hide !== undefined ? 1 - Math.min(1, Math.max(0, (u - f.rings.hide) / FADE_RING)) : 1;
        rings = { o: [], d: [], ...(f.rings.lines === false ? { lines: false } : {}) };
        f.rings.show.forEach((t, j) => {
          const on = t === null ? 0 : t < 0 ? (before[j] !== null && before[j] !== undefined ? 1 : Math.min(1, u / FADE_RING)) : Math.min(1, Math.max(0, (u - t) / FADE_RING));
          rings!.o.push((still ? (t === null ? 0 : 1) : on) * out);
          rings!.d.push(t === null ? 0 : t < 0 && before[j] !== null && before[j] !== undefined ? 1 : still ? 1 : on);
        });
        cells = 1 - out;
      }
      // The outlines: each in with its drawing, out over FADE_AREA at its `to` (or with the step); the newest brighter.
      let outlines: FocusNow['outlines'];
      if (f?.outlines?.length) {
        const on = f.outlines.filter((o) => still || u >= o.at);
        const newest = on.length ? on.reduce((a, b) => (b.at > a.at ? b : a)) : null;
        // With the card's lit rows (chartMorph.lit), the bright outlines are the rows lit now, in
        // step with the card; before the first, none.
        const lits = s.steps[i].chartMorph?.lit, litNow = lits ? (still ? undefined : lits.filter((l) => u >= l.at).pop()?.names ?? []) : undefined;
        outlines = on.map((o) => {
          const to = o.to ?? d;
          const w = still ? 1 : Math.max(0, Math.min(1, (u - o.at) / FADE_AREA, (to - u) / FADE_AREA));
          const bright = litNow && o.name ? litNow.includes(o.name) : o === newest;
          return { ring: o.ring, colour: o.colour, o: w, draw: still ? 1 : Math.min(1, Math.max(0, (u - o.at) / DRAW_AREA)), newest: bright, ...(o.name ? { name: o.name } : {}), ...(o.label ? { label: o.label } : {}), ...(o.note ? { note: o.note[lang] } : {}) };
        }).filter((o) => o.o > 0);
        if (!outlines.length) outlines = undefined;
      }
      // The reach: the stops and circles in, then the far cells lit (a halo fading over about a second and a
      // half), then the line drawn and its numbers.
      let reach: ReachNow | undefined;
      const r = f?.reach;
      if (r && (still || u >= r.at)) {
        const q = (x: number) => Math.round(clamp(x) * 50) / 50;
        const o = still ? 1 : q(Math.min((u - r.at) / FADE_AREA, ((r.to ?? d) - u) / FADE_AREA));
        const farO = still ? 1 : q((u - r.farAt) / FADE_AREA);
        const halo = still || u < r.farAt ? 0 : Math.round(Math.exp(-(u - r.farAt) / 0.5) * 50) / 50;
        const line = r.line && (still || u >= r.line.at) ? { from: r.line.from, to: r.line.to, draw: still ? 1 : q((u - r.line.at) / LINE_DRAW), ...(r.line.text ? { text: r.line.text[lang] } : {}), textO: still ? 1 : q((u - r.line.at - LINE_DRAW) / FADE_AREA) } : undefined;
        // The hero alone, then the others by their distance from it (centres), each faded in and lit, then settling.
        const ctr = (q: [number, number][]) => [q.reduce((a, p) => a + p[0], 0) / q.length, q.reduce((a, p) => a + p[1], 0) / q.length];
        const h0 = ctr(r.far[0] ?? [[0, 0]]), kx = Math.cos((h0[1] * Math.PI) / 180);
        const dist = r.far.map((q) => { const c = ctr(q); return Math.hypot((c[0] - h0[0]) * kx, c[1] - h0[1]); });
        const dmax = Math.max(1e-9, ...dist);
        const cells = r.far.map((_, j) => {
          const t = r.heroAt !== undefined ? (j === 0 ? r.heroAt : r.farAt + (r.ripple ?? 0) * (dist[j] / dmax)) : r.farAt;
          return still ? { o: 1, h: 0 } : { o: q((u - t) / 0.4), h: u < t ? 0 : Math.round(Math.exp(-(u - t) / 0.5) * 20) / 20 };
        });
        if (o > 0) reach = { o, stops: r.stops, radius: r.radius, far: r.far, farO: r.heroAt !== undefined && !still ? q((u - r.heroAt) / 0.4) : farO, halo, cells, colour: r.colour, ...(line ? { line } : {}) };
      }
      if (rings || outlines || reach) return { stops, mode, k, ...(reach ? { reach } : {}), ...(cell > 0 ? { cell, ring: f!.cell!.ring } : {}), ...(area > 0 ? { area, areaRing: f!.area!.ring, areaDim, areaHatch: !!f!.area!.hatch, areaDraw: still ? 1 : Math.min(1, Math.max(0, (u - f!.area!.at) / DRAW_AREA)) } : {}), ...(rings ? { rings, cells } : {}), ...(outlines ? { outlines } : {}) };
      if (cell > 0 || area > 0) return { stops, mode, k, ...(cell > 0 ? { cell, ring: f!.cell!.ring } : {}), ...(area > 0 ? { area, areaRing: f!.area!.ring, areaDim, areaHatch: !!f!.area!.hatch, areaDraw: still ? 1 : Math.min(1, Math.max(0, (u - f!.area!.at) / DRAW_AREA)) } : {}) };
      return stops > 0 || k > 0 ? { stops, mode, k } : null;
    }
    start += d;
  }
  return null;
}

let current: FocusNow | null = null;
let listener: ((f: FocusNow | null) => void) | null = null;
const same = (a: FocusNow | null, b: FocusNow | null) => a === b || (!!a && !!b && a.stops === b.stops && a.mode === b.mode && a.k === b.k && a.cell === b.cell && a.area === b.area && a.areaDim === b.areaDim && a.areaDraw === b.areaDraw && JSON.stringify(a.rings) === JSON.stringify(b.rings) && a.cells === b.cells && JSON.stringify(a.outlines?.map((o) => [o.o, o.draw, o.newest, o.colour, o.ring, o.note])) === JSON.stringify(b.outlines?.map((o) => [o.o, o.draw, o.newest, o.colour, o.ring, o.note])) && JSON.stringify(a.reach && { ...a.reach, stops: 0, far: 0 }) === JSON.stringify(b.reach && { ...b.reach, stops: 0, far: 0 }));
/** The clip's focus now (null: none, the lines and stops as they are). */
export function setFocus(f: FocusNow | null) { if (same(f, current)) return; current = f; listener?.(f); }
export const focusNow = () => current;
export function onFocus(fn: ((f: FocusNow | null) => void) | null) { listener = fn; }
