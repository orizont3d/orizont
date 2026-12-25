// The blue hour: just after sunset the street is in shadow while the tops of the tallest towers still catch the sun.
// A point at height h sees the sun while the horizon's dip from there, about sqrt(2h / R), is larger than the sun's
// depth below the apparent horizon (atmospheric refraction lifts it about 0.57 degrees at the horizon). So above h =
// R x depth^2 / 2 a facade is still sunlit: computed from the real sun and the buildings' heights.
const R = 6371000;
export const REFRACTION_DEG = 0.57;

export interface BlueHourLook { enabled: boolean; color: string; maxDepth: number }
export const BLUE_HOUR: BlueHourLook = { enabled: false, color: '#e8a865', maxDepth: 4 };

/** The height (m) above which a facade still sees the sun at this solar altitude (degrees); 0 while the sun is up for
 *  the street, null once it is too deep for any building (deeper than `maxDepth` degrees below the apparent horizon). */
export function sunlitAbove(altitudeDeg: number, maxDepth = 4): number | null {
  const depth = -(altitudeDeg + REFRACTION_DEG);
  if (depth <= 0) return 0;
  if (depth > maxDepth) return null;
  const d = (depth * Math.PI) / 180;
  return (R * d * d) / 2;
}
