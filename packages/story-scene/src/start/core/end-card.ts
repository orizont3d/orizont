// The clip's ending: our night globe in the middle, the 30 days of the series as a
// ring of boxes around it. From the first frame the ring is centred on the clip's day (its box in front, the largest,
// filled with its thumbnail), then it turns slowly and steadily to the end. Past days are filled, future days stay
// empty with their number and theme (nothing undone shown as done). Pure geometry here; the drawing in ui/end-card-draw.ts.

// The span the ring's slow turn is measured over (ringBoxes).: the ending's own timings (the fly-out, the
// cross-fade, the 3 s hold) are core/ending.ts.
export const END_SECONDS = 10;
export const DAYS = 30;
/** How far the ring turns over the ending, degrees (slow: about a box and a half). */
export const TURN_DEG = 18;

export type BoxState = 'past' | 'current' | 'future';
export const boxState = (box: number, day: number): BoxState => (box < day ? 'past' : box === day ? 'current' : 'future');

export interface RingBox { day: number; x: number; y: number; scale: number; depth: number; state: BoxState }

/**
 * The 30 boxes at time `t` (seconds into the ending) on an ellipse of radii `rx`, `ry` around (cx, cy): the clip's day
 * at the front (angle 0, the bottom of the ellipse, depth 1) at t = 0, the ring turning by TURN_DEG over END_SECONDS.
 * Sorted back to front (draw in this order). Scale 0.5 at the back to 1 at the front, the current day's box bigger.
 */
export function ringBoxes(day: number, t: number, cx: number, cy: number, rx: number, ry: number): RingBox[] {
  return ringAt(day, ((Math.min(Math.max(t, 0), END_SECONDS) / END_SECONDS) * TURN_DEG * Math.PI) / 180, cx, cy, rx, ry);
}

/** The same ring turned by `turn` radians from the day at the front (the start page turns it on its own clock). */
export function ringAt(day: number, turn: number, cx: number, cy: number, rx: number, ry: number): RingBox[] {
  const step = (2 * Math.PI) / DAYS;
  const out: RingBox[] = [];
  for (let d = 1; d <= DAYS; d++) {
    const a = (d - day) * step + turn;
    const depth = Math.cos(a);
    const state = boxState(d, day);
    out.push({ day: d, x: cx + rx * Math.sin(a), y: cy + ry * depth, depth, scale: (0.5 + 0.5 * (depth + 1) / 2) * (state === 'current' ? 1.6 : 1), state });
  }
  return out.sort((p, q) => p.depth - q.depth);
}

export interface AppEnd { title: string }
export const appEndOf = (story: { title: Record<'ro' | 'en', string> }, lang: 'ro' | 'en'): AppEnd => ({ title: story.title[lang] });

/** "Ziua N/30" / "Day N/30": the series' signature, the only text of the ending. */
export const dayLabel = (day: number, lang: 'ro' | 'en') => `${lang === 'ro' ? 'Ziua' : 'Day'} ${day}/${DAYS}`;

export const SERIES_TITLE = '#30DayMapChallenge 2026';

/** The places named on the ending's globe: every place with a story on the clip's day, the clip's own first. */
export function endPlaces(day: number, place: string, all: { day: number; place: string }[]): string[] {
  return [...new Set([place, ...all.filter((s) => s.day === day).map((s) => s.place)])];
}

/** The themes of the days without a story yet (the official list of #30DayMapChallenge 2026). */
export const LATE_THEMES: Record<number, string> = { 30: 'Pen & paper' };

export function campaignDay(today: string): number {
  if (today < '2026-11-01') return 1;
  if (today > '2026-11-30') return DAYS;
  return Number(today.slice(8, 10));
}

/** The turn (radians) that brings `day` to the front of a ring centred on `centre`. */
export const turnTo = (day: number, centre: number) => (-(day - centre) * 2 * Math.PI) / DAYS;
