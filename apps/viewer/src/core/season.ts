// The date through the year: a day of the year on a slider, keeping the hour, with the seasons' turning points
// marked. The solstices and equinoxes move by a day from year to year: their dates here are the usual ones, labelled
// as approximate ticks on the scale, not used in any computation of light (that is suncalc on the real date).

const DAY = 86400000;
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysIn = (year: number) => (isLeap(year) ? 366 : 365);

/** 1-based day of the year of 'YYYY-MM-DD'. */
export function dayOfYear(date: string): number {
  const y = +date.slice(0, 4);
  return Math.round((Date.UTC(y, +date.slice(5, 7) - 1, +date.slice(8, 10)) - Date.UTC(y, 0, 1)) / DAY) + 1;
}

/** 'YYYY-MM-DD' of day `n` (1-based, clamped to the year) of `year`. */
export function dateOfDay(year: number, n: number): string {
  const d = new Date(Date.UTC(year, 0, 1) + (Math.min(daysIn(year), Math.max(1, Math.round(n))) - 1) * DAY);
  return d.toISOString().slice(0, 10);
}

/** The clock moved to another day of the same year, the hour kept ('YYYY-MM-DDTHH:MM'). */
export function withDay(t: string, n: number): string {
  return `${dateOfDay(+t.slice(0, 4), n)}${t.slice(10, 16)}`;
}

/** The seasons' turning points on the scale (day of the year; approximate, see above). */
export function seasonTicks(year: number): { id: 'spring' | 'summer' | 'autumn' | 'winter'; day: number }[] {
  return [
    { id: 'spring', day: dayOfYear(`${year}-03-20`) },
    { id: 'summer', day: dayOfYear(`${year}-06-21`) },
    { id: 'autumn', day: dayOfYear(`${year}-09-22`) },
    { id: 'winter', day: dayOfYear(`${year}-12-21`) },
  ];
}
