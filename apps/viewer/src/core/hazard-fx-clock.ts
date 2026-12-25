// M1c: the clock of a step's look inside a clip, shared by the three hazard looks (quakePulses,
// waveFronts, feltFlames). The same rule as the rivers' clock (core/river-pulses.ts riverClockAt): the seconds since
// the start of the step that turns the look on (of the first of them when steps in a row keep it on), null on a step
// without it. A frame is a function of the clip's time: no wall clock, no random number. Pure.

export function stepClockAt(s: { steps: { duration: number; fx?: unknown }[] }, key: string, t: number): number | null {
  const on = (st: { fx?: unknown }) => !!(st.fx as Record<string, { enabled?: boolean } | undefined> | undefined)?.[key]?.enabled;
  let start = 0, run: number | null = null;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    run = on(st) ? run ?? start : null;
    if (t < start + st.duration || i === s.steps.length - 1) return run === null ? null : Math.max(0, t - run);
    start += st.duration;
  }
  return null;
}

/** One event file of the hazards module (data/<place>/hazard-<event>.json), the parts the looks read. */
export interface HazardEventFile {
  origin?: { lat: number; lon: number; depth_km: number; mag: number; time_utc: string };
  cities?: { id: string; name: { ro: string; en: string }; lat: number; lon: number; epi_km: number; p_s: number; s_s: number; sp_s: number; p_clock?: string; s_clock?: string; cdi?: number | null; cdi_n?: number; few?: boolean }[];
  series?: { traveltime?: { km: number; p_s: number; s_s: number }[]; global?: [number, number, number, number, number][];
    /** Every M2.5+ event of the same 30 days (its faint flames add up); `global` is its M5+ part. */
    global_all?: [number, number, number, number, number][] };
}

/** Where a place's event file lives (the first event of place.hazards.events); null for a place without one. */
export const hazardEventPath = (place: { id: string; hazards?: { events: string[] } }): string | null => {
  const id = place.hazards?.events?.[0];
  return id ? `data/${place.id}/hazard-${id}.json` : null;
};
