// In Play the clip's clock moves a minute every ~17 ms there, and
// each move set the map's whole time (light, sky, the relief's shading over every layer, the 3D layers' sun). Play
// applies it when the light has moved visibly: CLOCK_STEP_MIN minutes of clock since the last time it did, or another
// day / a jump back, and at most once every CLOCK_MIN_MS of wall time. The export sets it on every frame, as before.
export const CLOCK_STEP_MIN = 5;
export const CLOCK_MIN_MS = 100;

const minutesOf = (t: string) => { const d = Date.parse(`${t}:00Z`); return Number.isFinite(d) ? d / 60000 : NaN; };

/** Whether Play applies `next` after having applied `last` `msSince` ms ago. */
export function clockDue(last: string | null, next: string, msSince: number): boolean {
  if (last === null) return true;
  if (last === next) return false;
  const a = minutesOf(last), b = minutesOf(next);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return true;
  if (b < a || Math.abs(b - a) >= 24 * 60) return true;
  return b - a >= CLOCK_STEP_MIN && msSince >= CLOCK_MIN_MS;
}
