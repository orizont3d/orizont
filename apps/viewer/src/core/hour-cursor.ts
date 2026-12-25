// An hourly chart whose cursor follows the step's own clock,
// from `t` to `t2`. The clip's chart is an image, so it is drawn once per half hour of the step's span (not 24 x 2
// images for every hourly chart, only the half hours the step passes through).

/** The local hour (0-23.99) of a clock "YYYY-MM-DDTHH:MM", or null. */
export function hourOf(clock: string | undefined): number | null {
  const m = clock?.match(/T(\d{2}):(\d{2})/);
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
}

/** The half hour a cursor is drawn at (the image's key): 7.83 -> 7.5. */
export const halfHour = (h: number) => Math.floor(h * 2) / 2;

/** The half hours of a step running from `t` to `t2` (both "YYYY-MM-DDTHH:MM", the same day), or [] when it has no span. */
export function halfHoursOf(t: string | undefined, t2: string | undefined): number[] {
  const a = hourOf(t), b = hourOf(t2);
  if (a === null || b === null || b <= a) return [];
  const out: number[] = [];
  for (let h = halfHour(a); h <= b; h += 0.5) out.push(h);
  return out;
}

/** Whether a step's chart follows its clock: an hourly series on a step with a span (`t` to `t2`). */
export const followsClock = (kind: string | undefined, st: { t?: string; t2?: string }) => kind === 'hours' && halfHoursOf(st.t, st.t2).length > 0;
