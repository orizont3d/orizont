// SPDX-License-Identifier: Apache-2.0
// The series a story belongs to, when its days are given in stories/series: `days.json` (each day's theme and story) and
// a picture per day (`<day>.webp`). The ending draws the ring of days from them, so the days whose stories are not in
// this repository have their picture too. A story the list does not name is in no series, whatever its day.
/** `inspired`: whose work the day's map took something from, and what; written under the day at the end of its story. */
export interface SeriesDay { day: number; theme: string; story: string; inspired?: { by: string; took: Record<'ro' | 'en', string> } }
export interface SeriesDays { title: string; days: SeriesDay[] }

/** The series given in stories/series, null without one. */
export const seriesList = Object.values(import.meta.glob<SeriesDays>('../../../../stories/series/days.json', { eager: true, import: 'default' }))[0] ?? null;
const files = import.meta.glob<string>('../../../../stories/series/*.webp', { eager: true, import: 'default', query: '?url' });
const pictures: Record<number, string> = Object.fromEntries(Object.entries(files).map(([path, url]) => [Number(path.split('/').pop()!.replace(/\.webp$/, '')), url]));

export interface SeriesRing { inspired(lang: 'ro' | 'en'): string | null; theme(day: number): string | undefined; picture(day: number): string | undefined }
/** The ring of the story's series; null for a story that is not in it, or whose own day has no picture. */
export function seriesRing(story: { id: string; day: number }, from: SeriesDays | null = seriesList, shots: Record<number, string> = pictures): SeriesRing | null {
  const own = from?.days.find((d) => d.day === story.day && d.story === story.id);
  if (!from || !own || !shots[story.day]) return null;
  return { inspired: (lang) => (own.inspired ? `${lang === 'ro' ? 'Inspirată de' : 'Inspired by'} ${own.inspired.by} · ${own.inspired.took[lang]}` : null), theme: (day) => from.days.find((d) => d.day === day)?.theme, picture: (day) => shots[day] };
}
