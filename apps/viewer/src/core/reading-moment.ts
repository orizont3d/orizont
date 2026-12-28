// The reading's moment: the step on the map and its progress, eased toward what the scroll asks for, so a wheel's jumps
// become one movement. Everything the reading shows (camera, clock, elements) is drawn from this one moment.
export interface Moment { i: number; p: number }

const NEAR = 0.0005, FAR = 1.5, RATE = 9;
/** A moment as one number, in steps; a step's end stays its own, before the next one's start. */
export const placeOf = (m: Moment) => m.i + Math.max(0, Math.min(1 - 1e-6, m.p));
export const momentOf = (x: number): Moment => { const i = Math.max(0, Math.floor(x)); return { i, p: x - i }; };
/** The place after `dt` seconds on the way to `to`: at once when it is there, more than a step and a half away, or
 *  `still` (reduced motion). */
export function nextPlace(at: number, to: number, dt: number, still = false): number {
  const d = to - at;
  if (still || Math.abs(d) < NEAR || Math.abs(d) > FAR) return to;
  return at + d * (1 - Math.exp(-RATE * Math.max(0, dt)));
}

/** Runs a frame while the moment is on its way; none once it stands. `draw` says whether it needs another frame. */
export function momentRun(draw: (m: Moment, dt: number) => boolean, still = false) {
  let at: number | null = null, to = 0, raf = 0, last = 0;
  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
    at = at === null ? to : nextPlace(at, to, dt, still);
    const more = draw(momentOf(at), dt);
    if (at !== to || more) raf = requestAnimationFrame(frame); else last = 0;
  };
  return {
    /** The moment to go to; `jump`: at once. */
    to(m: Moment, jump = false) { to = placeOf(m); if (jump) at = null; if (!raf) raf = requestAnimationFrame(frame); },
    stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; at = null; },
  };
}
