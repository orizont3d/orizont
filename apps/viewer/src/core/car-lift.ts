// Practical and real, after eVTOL vertiports and automated underground car parks with a lift: a round pad, a little
// raised, on the hero car park's edge; one of the flying cars (the W5 hull) comes in low, slows, and comes down
// vertically over it; the pad sinks with the car into the car park's shaft (its walls and lights seen in the
// opening); a grass-covered lid closes over it in two halves, and the park is whole again. Illustrative (class S): no
// number over it. A pure function of the seconds into its step (N7); under reduced motion the final still state.
// three/car-lift-layer.ts draws it, map/car-lift.ts puts it on the map, fx/clock.ts feeds the frame.
import type { Story } from './stories';

export const HERO_PARK: [number, number] = [23.5410, 46.7586];

export interface CarLiftLook {
  enabled: boolean;
  /** The pad's centre [lng, lat]; default: the hero car park. */
  at: [number, number];
  /** The lift's axis, radians counter-clockwise from east; its
   *  two lid halves slide apart along it (core/park-alleys.ts padOnEdge gives the edge's). Default 0 (east). */
  angle?: number;
  /** The pad's radius (m); the shaft's opening is 0.3 m wider. */
  pad: number;
  /** The shaft's depth under the ground (m): the pad's top at the bottom. */
  depth: number;
  /** Where the car comes in from, metres from the pad [east, north, up]. */
  from: [number, number, number];
  /** 'level' flies the approach at `from`'s height, clear of
   *  the roofs under it, and comes down vertically only over the pad (from that height to the pad); 'glide' (the
   *  default) the straight slope down to `hover` over the pad, then down. */
  approach?: 'glide' | 'level';
  /** The height (m) over the pad where it stops and turns to a vertical descent. */
  hover: number;
  /** The car's size over its real one (the step's wide view; illustrative anyway). */
  scale: number;
  /** The sequence's length (s); default: its step's duration. */
  seconds?: number;
  /** Seconds into the step at which it starts. */
  offset: number;
}
export const CAR_LIFT: CarLiftLook = { enabled: false, at: HERO_PARK, pad: 6, depth: 10, from: [-150, -60, 40], hover: 12, scale: 1.5, offset: 0 };
/** The step's label. */
export const CAR_LIFT_LABEL = { en: 'The landing pad and the car lift are illustrative', ro: 'Platforma de aterizare și liftul pentru mașini sunt ilustrative' };

export function carLiftLook(fx: Record<string, unknown> | undefined): CarLiftLook {
  return { ...CAR_LIFT, ...((fx?.carLift ?? {}) as Partial<CarLiftLook>) };
}

/** The phases, as shares of the sequence: in, down, rest, lift, lid. */
export const LIFT_PHASES = { approach: [0, 0.32], descend: [0.32, 0.52], lift: [0.58, 0.86], lid: [0.84, 1] } as const;

export interface LiftFrame {
  /** 0..1 through the sequence. */
  u: number;
  /** The car in the pad's frame (m: x east, y north, z up from the ground to its centre), its heading (rad from +x). */
  car: { x: number; y: number; z: number; yaw: number; shown: boolean };
  /** The pad's top, metres from the ground (0.3 raised .. -depth). */
  pad: number;
  /** The lid: 0 open .. 1 closed. */
  lid: number;
  /** The car's height over the pad's top (m), for its hover light on the pad. */
  over: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const inOut = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
/** The car's braking: fast in, slow at the end (a cubic ease-out). */
const out = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const span = (u: number, [a, b]: readonly [number, number]) => (u - a) / (b - a);
/** The pad's top at rest, a little over the grass. */
export const PAD_RAISED = 0.3;
/** The hull's belly under its centre (m, at scale 1: core/flying-cars.ts carSection, 0.14 - 0.75). */
const BELLY = 0.61;

export function liftAt(into: number, look: Pick<CarLiftLook, 'from' | 'hover' | 'depth' | 'scale' | 'offset' | 'approach'> & { seconds: number }, still = false): LiftFrame {
  const u = still ? 1 : clamp01((into - look.offset) / Math.max(0.5, look.seconds));
  const P = LIFT_PHASES, [fx, fy, fz] = look.from;
  const pad = PAD_RAISED - (PAD_RAISED + look.depth) * inOut(span(u, P.lift));
  const rest = pad + BELLY * look.scale;
  const a = out(span(u, P.approach));
  const level = look.approach === 'level';
  const hoverZ = level ? fz : PAD_RAISED + BELLY * look.scale + look.hover;
  let z = level ? fz : fz + (hoverZ - fz) * a;
  if (u >= P.descend[0]) z = hoverZ + (PAD_RAISED + BELLY * look.scale - hoverZ) * inOut(span(u, P.descend));
  if (u >= P.lift[0]) z = rest;
  const lid = inOut(span(u, P.lid));
  return {
    u,
    car: { x: fx * (1 - a), y: fy * (1 - a), z, yaw: Math.atan2(-fy, -fx), shown: lid < 0.999 },
    pad, lid, over: Math.max(0, z - BELLY * look.scale - pad),
  };
}

/** The approach in the car park's axis and clear of the roofs: `from` along `angle` (the side of the pad whose
 *  roofs are lower), `dist` metres out, at the tallest roof crossed plus `clear` metres, never under `floor` (the
 *  street trees and lamps). `roofAt(x, y)` the roof's
 *  height (m) at a point in the pad's frame (metres east / north of it), 0 where no building stands. Pure. */
export function levelApproach(angle: number, dist: number, clear: number, roofAt: (x: number, y: number) => number, floor = 0): [number, number, number] {
  let best: [number, number, number] | null = null;
  for (const sg of [-1, 1]) {
    const dx = Math.cos(angle) * sg, dy = Math.sin(angle) * sg;
    let top = 0;
    for (let d = 0; d <= dist; d += 1) top = Math.max(top, roofAt(dx * d, dy * d));
    const z = Math.max(floor, Math.ceil(top + clear));
    if (!best || z < best[2]) best = [Math.round(dx * dist), Math.round(dy * dist), z];
  }
  return best!;
}

/** The frame at clip time `t`, or null on a step without fx.carLift on. */
export function carLiftAt(s: Pick<Story, 'steps'>, t: number, reduced = false): LiftFrame | null {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    if (t < start + st.duration || i === s.steps.length - 1) {
      const look = carLiftLook(st.fx as Record<string, unknown> | undefined);
      if (!look.enabled) return null;
      return liftAt(Math.max(0, t - start), { ...look, seconds: look.seconds ?? st.duration }, reduced);
    }
    start += st.duration;
  }
  return null;
}

let current: LiftFrame | null = null;
/** Set once per frame by the clip's clock (fx/clock.ts); null outside a clip. */
export function setCarLiftFrame(f: LiftFrame | null) { current = f; }
export const carLiftFrame = () => current;
