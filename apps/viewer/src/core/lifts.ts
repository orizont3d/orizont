// Cabins on the real aerialways: the lines are OSM's; how many cabins and how fast is a drawing after the usual
// figures of each kind, on the animation clock (the same live and in a clip). A gondola or a chair lift is a loop:
// cabins go up on one side of the line and down on the other; a cable car is two cabins shuttling, one up while the
// other comes down, with a pause at the stations.

export interface LiftsLook { enabled: boolean; color: string; speed: number; clearance: number }
export const LIFTS: LiftsLook = { enabled: false, color: '', speed: 1, clearance: 12 };

export type LiftKind = 'cable_car' | 'gondola' | 'chair_lift' | 'mixed_lift';
/** Metres between cabins and line speed (m/s) by kind; a cable car's is its travel speed. */
export const LIFT_KINDS: Record<LiftKind, { spacing: number; speed: number; size: number }> = {
  gondola: { spacing: 70, speed: 5, size: 2.4 },
  mixed_lift: { spacing: 45, speed: 4, size: 2 },
  chair_lift: { spacing: 28, speed: 2.3, size: 1.4 },
  cable_car: { spacing: 0, speed: 8, size: 4.5 },
};
/** Seconds a cable car waits at each station. */
export const DWELL_S = 20;

export interface Cabin { s: number; side: 1 | -1 }

/** The cabins on a line `length` metres long at `t` seconds: where along it (metres from the lower station) and which
 *  side of the loop (1 going up, -1 coming down). */
export function cabinsAt(kind: LiftKind, length: number, t: number, speedScale = 1): Cabin[] {
  const k = LIFT_KINDS[kind], v = k.speed * speedScale;
  if (length <= 0 || v <= 0) return [];
  if (kind === 'cable_car') {
    const travel = length / v, cycle = 2 * (travel + DWELL_S), u = ((t % cycle) + cycle) % cycle;
    // 0..travel up, dwell, travel down, dwell; the other cabin mirrors it.
    const p = u < travel ? u / travel : u < travel + DWELL_S ? 1 : u < 2 * travel + DWELL_S ? 1 - (u - travel - DWELL_S) / travel : 0;
    return [{ s: p * length, side: 1 }, { s: (1 - p) * length, side: -1 }];
  }
  const loop = 2 * length, n = Math.max(2, Math.round(loop / k.spacing)), gap = loop / n, out: Cabin[] = [];
  for (let i = 0; i < n; i++) {
    const s = (((t * v + i * gap) % loop) + loop) % loop;
    out.push(s < length ? { s, side: 1 } : { s: loop - s, side: -1 });
  }
  return out;
}
