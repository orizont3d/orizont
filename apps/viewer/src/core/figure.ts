// A person at human scale on the map: a figure for scale, standing, and a walker along a route. Their size is fixed in
// metres (1.75 m), never scaled for visibility: the point is to read the city's size against a person. The walk is a
// function of the distance walked (one stride cycle per 1.4 m), not of time: frame-exact in an export, still when the
// walker stops.

export const PERSON_M = 1.75;
export const STRIDE_M = 1.4;

export interface FigureLook { enabled: boolean; walker: boolean; color: string }
/** fx.figure: the standing figure at the story's focus (or the view's centre); the walker on a ride's route. */
export const FIGURE: FigureLook = { enabled: false, walker: false, color: '' };

/** The pose at `distance` metres walked: leg and arm swing (radians, opposite phases), and a small bob (metres). */
export function gait(distance: number | null): { leg: number; arm: number; bob: number } {
  if (distance === null) return { leg: 0, arm: 0, bob: 0 };
  const phase = (distance / STRIDE_M) * Math.PI * 2;
  return { leg: Math.sin(phase) * 0.45, arm: -Math.sin(phase) * 0.35, bob: Math.abs(Math.cos(phase)) * 0.03 };
}
