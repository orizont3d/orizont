// EVERY pin / leader line of the app goes
// through this one function: one straight segment when the two ends share an x or a y, otherwise an L with ONE right-angle bend
// (vertical first by default, then horizontal). Never a diagonal. Tested in ui/leader.test.ts on every pin the clips draw.
import type { Ctx } from './clip-overlay/step-at-time';

export type Pt = [number, number];

/** The leader's points from the place `from` to the label's end `to`: vertical then horizontal (`first` 'v'), or horizontal then vertical ('h'). */
export function leaderPath(from: Pt, to: Pt, first: 'v' | 'h' = 'v'): Pt[] {
  if (from[0] === to[0] || from[1] === to[1]) return [from, to];
  return first === 'v' ? [from, [from[0], to[1]], to] : [from, [to[0], from[1]], to];
}

/** True when every segment of `pts` is horizontal or vertical. */
export const isOrthogonal = (pts: Pt[], eps = 1e-6) => pts.every((p, i) => i === 0 || Math.abs(p[0] - pts[i - 1][0]) < eps || Math.abs(p[1] - pts[i - 1][1]) < eps);

/** Strokes the leader with the context's current style. */
export function strokeLeader(g: Ctx, from: Pt, to: Pt, first: 'v' | 'h' = 'v') {
  const pts = leaderPath(from, to, first);
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.stroke();
}
