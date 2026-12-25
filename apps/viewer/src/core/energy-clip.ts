// What the energy layers show at a moment of the clip, on the clip's own clock (Play
// and the export alike). Pure; map/energy-look.ts draws it.
//  - fx.powerPulses { direction: 'grid' | 'roofs', from? }: small lights running along the OpenStreetMap power lines,
//    away from `from` (the 400 kV line's end, east of the city) with 'grid', towards it with 'roofs', where the roofs
//    light up too. ILLUSTRATIVE: the direction of a network drawn as a story, never a measured flow (the step says so);
//  - fx.energyRoofs { reveal }: the large or flat roofs (modules/energie, 0.05 ha or more, or flat) appear largest
//    first over `reveal` seconds after the camera lands; with reduced motion all at once.
import type { Story } from './stories';

export interface EnergyFrame {
  /** The pulses: their direction, the point they leave from (or run to), the seconds they have run. */
  pulses?: { direction: 'grid' | 'roofs'; from: [number, number] | null; seconds: number } | null;
  /** The roofs drawn: those of at least this footprint (ha); 0 = all of them; Infinity = none yet. */
  roofsFrom?: number | null;
  /** The roofs' opacity on the close-ups (the panels are the subject), 1 elsewhere. */
  roofOpacity?: number | null;
  /** The roof lit first, whatever its size (the hero roof's id); the reveal grows from it. */
  roofHero?: string | null;
  /** The roofs flash once (0..1) as the turn starts, before the lights leave them. */
  roofFlash?: number | null;
}

/** The roofs' flash at the turn: up and down once over this many seconds after the camera lands; the lights leave
 *  the roofs once it has peaked. */
export const ROOF_FLASH = 1.4;

/** The largest footprint the reveal starts from (ha): a roof over this is drawn from the first frame. */
export const ROOF_REVEAL_TOP = 2;
/** The smallest the layer draws (modules/energie's rule, core/green-roof.ts). */
export const ROOF_REVEAL_FLOOR = 0.05;

interface EnergyFx {
  powerPulses?: { enabled?: boolean; direction?: 'grid' | 'roofs'; from?: [number, number]; flash?: boolean };
  energyRoofs?: { enabled?: boolean; reveal?: number; hide?: boolean; dim?: number; /** The roof first (an id) */ from?: string; /** its seconds alone */ heroFor?: number; /** 14:45: the seconds before it lights (a little zoom out first) */ heroAt?: number; /** count from the step's start, not the landing */ fromStart?: boolean };
}

/** The footprint the roofs are drawn from `k` (0..1) into the reveal: log-spaced from ROOF_REVEAL_TOP down to the
 *  floor (the many small roofs come in last, the few large ones first); 0 at the end (the flat roofs of any size). */
export function roofThreshold(k: number): number {
  if (k >= 1) return 0;
  const x = Math.min(1, Math.max(0, k));
  return Math.exp(Math.log(ROOF_REVEAL_TOP) + (Math.log(ROOF_REVEAL_FLOOR) - Math.log(ROOF_REVEAL_TOP)) * x);
}

export function energyAt(s: Pick<Story, 'steps'>, t: number, reduced = false): EnergyFrame | null {
  let start = 0;
  for (const st of s.steps) {
    const last = st === s.steps[s.steps.length - 1];
    if (t < start + st.duration || last) {
      const fx = (st.fx ?? {}) as EnergyFx;
      const landed = Math.max(0, t - start - (st.fly ?? 0));
      const r: EnergyFrame = {};
      const p = fx.powerPulses;
      if (p?.enabled) {
        // from the roofs: they flash first, the lights leave them from the flash's peak (none before)
        const wait = p.flash ? ROOF_FLASH / 2 : 0;
        if (p.flash) r.roofFlash = reduced ? 0 : landed < ROOF_FLASH ? Math.sin((Math.PI * landed) / ROOF_FLASH) : 0;
        if (reduced || !p.flash || landed >= wait) r.pulses = { direction: p.direction ?? 'grid', from: p.from ?? null, seconds: reduced ? 0 : Math.max(0, p.flash ? landed - wait : t - start) };
      }
      const e = fx.energyRoofs;
      // `hide`: the steps before the roofs' own keep them out, so the reveal is the first time they show
      // `from` lit alone for `heroFor`
      // seconds, then the others largest first over `reveal`, on the step's own clock when `fromStart`
      const el = e?.fromStart ? Math.max(0, t - start) : landed, at0 = e?.from ? e.heroAt ?? 0 : 0, lead = e?.from ? at0 + (e.heroFor ?? 0) : 0;
      if (e?.enabled && (e.hide || e.reveal !== undefined)) r.roofsFrom = e.hide ? Infinity : reduced ? 0 : el < lead ? Infinity : roofThreshold((el - lead) / Math.max(0.001, e.reveal ?? 3));
      if (e?.enabled && e.from && !e.hide && (reduced || el >= at0)) r.roofHero = e.from;
      if (e?.enabled && e.dim !== undefined) r.roofOpacity = e.dim;
      return r.pulses || r.roofsFrom != null || r.roofFlash != null || r.roofOpacity != null || r.roofHero != null ? r : null;
    }
    start += st.duration;
  }
  return null;
}

let current: EnergyFrame | null = null;
let listener: ((r: EnergyFrame | null) => void) | null = null;
/** Sent on every change (the pulses move every frame). */
export function setEnergy(r: EnergyFrame | null) {
  if (r === null && current === null) return;
  current = r; listener?.(r);
}
export function onEnergy(fn: ((r: EnergyFrame | null) => void) | null) { listener = fn; if (fn) fn(current); }
/** The frame last sent (applied again when the map's style changes under it). */
export const energyNow = () => current;

// ---------------------------------------------------------------------------------------------------------------
// The pulses along the lines (pure: the map module hands it the lines it reads from the tiles).

export type Line = [number, number][];
/** Metres between two pulses on a line, and their speed (m/s). */
export const PULSE_SPACING = 260, PULSE_SPEED = 260;

const M_LAT = 111_132;
const metres = (a: [number, number], b: [number, number]) => {
  const k = Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180)) * 111_320;
  return Math.hypot((b[0] - a[0]) * k, (b[1] - a[1]) * M_LAT);
};

/** Each line oriented away from `from` (its nearer end first) for 'grid', towards it for 'roofs'; with no point, as drawn. */
export function orient(lines: Line[], from: [number, number] | null, direction: 'grid' | 'roofs'): Line[] {
  return lines.map((l) => {
    if (l.length < 2 || !from) return direction === 'roofs' ? [...l].reverse() : l;
    const away = metres(l[0], from) <= metres(l[l.length - 1], from);
    return away === (direction === 'grid') ? l : [...l].reverse();
  });
}

/** The pulses' positions `seconds` in: one every PULSE_SPACING metres along each line, moving at PULSE_SPEED. */
export function pulsePoints(lines: Line[], seconds: number): [number, number][] {
  const out: [number, number][] = [];
  const shift = (seconds * PULSE_SPEED) % PULSE_SPACING;
  for (const l of lines) {
    let along = 0, next = shift;
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i], d = metres(a, b);
      while (d > 0 && next <= along + d) {
        const k = (next - along) / d;
        out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
        next += PULSE_SPACING;
      }
      along += d;
    }
  }
  return out;
}
