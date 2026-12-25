// Arcs with a travelling bright head: every air route from the place's airport as a raised great-circle arc, its
// height a share of its length, a bright head running along it on the shared clock, thicker for more passengers.
// Pure numbers here; three/arcs-layer.ts draws them.

/** fx.arcs.*. Colours empty = the theme's accent (arc) and sun (head). */
export const ARCS = {
  /** The arc's top as a share of its length. */
  height: 0.12,
  /** Seconds for a head to cross an arc of 1000 km (longer arcs take longer). */
  period: 6,
  /** The head's tail, share of the arc. */
  tail: 0.18,
  /** The arc itself, opacity. */
  base: 0.35,
  /** Width px for the busiest route; the others by the square root of their passengers. */
  width: 4,
  color: '',
  headColor: '',
};
export type ArcsLook = typeof ARCS;

/** The arc's height at t (0..1) along a route of `km`: a sine bump, `height` x the length at the middle. */
export function arcHeightM(t: number, km: number, height: number): number {
  return Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * height * km * 1000;
}

/** Where the head is (0..1) at `seconds` on a route of `km`, each route starting at its own phase. */
export function headAt(seconds: number, km: number, period: number, phase: number): number {
  const dur = Math.max(0.5, period * Math.max(0.2, km / 1000));
  return (((seconds / dur + phase) % 1) + 1) % 1;
}

/** Width of a route's arc: the busiest gets `width`, the others by sqrt(passengers / max), at least a hairline. */
export function arcWidth(passengers: number | null, max: number, width: number): number {
  if (!passengers || max <= 0) return Math.max(0.6, width * 0.15);
  return Math.max(0.6, width * Math.sqrt(passengers / max));
}

/** A stable phase in 0..1 from a route id. */
export function phaseOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
