// While a clip plays, the year of the step that runs the years comes
// from ONE function (ui/clip-overlay/clip-year.ts clipYear, on the clip's own clock) and is pushed here; the app's counter and the map's filter read it instead of
// their own live clock, so the counter, the chart's cursor and the map show the same year at every frame. null = no clip year (the app's own run applies).
let current: number | null = null;
const listeners = new Set<() => void>();
export const getClipReveal = () => current;
export function setClipReveal(y: number | null) { if (y === current) return; current = y; for (const l of listeners) l(); }
export const subscribeClipReveal = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
