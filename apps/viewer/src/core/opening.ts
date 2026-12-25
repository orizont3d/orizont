// "Open now": the pipeline keeps a food place's or market's OSM opening hours as a week of half hours; here the slot
// of the clock's moment and the opacity expression that reads it: open bright, closed faint, no readable hours in
// between ("unknown", not a guess).

/** The half-hour slot (0-335) of a place-local date ("2026-11-23") and time. */
export function openSlot(date: string, hours: number, minutes: number): number {
  const [y, m, d] = date.split('-').map(Number);
  const monday0 = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return monday0 * 48 + Math.min(47, Math.max(0, hours * 2 + (minutes >= 30 ? 1 : 0)));
}

export const OPEN_LOOK = { open: 1, closed: 0.18, unknown: 0.5 };

/** The circle opacity of the food places at a slot. */
export function openOpacity(slot: number, look = OPEN_LOOK): unknown[] {
  return ['case', ['!', ['has', 'oh']], look.unknown, ['==', ['slice', ['get', 'oh'], slot, slot + 1], '1'], look.open, look.closed];
}
