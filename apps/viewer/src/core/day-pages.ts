// Each page opens with the data's authors (the first line credits them), then the day, the place, the question and
// the way into the map. Built from the stories and the modules' own credits, nothing typed twice; local until the
// launch.
import type { OdModule } from './module';
import type { Story } from './stories';
import type { Credit, Lang, Place } from './types';

export const dayDate = (day: number): string => new Date(Date.UTC(2026, 10, day)).toISOString().slice(0, 10);

export function catalogueStories(stories: Story[]): Story[] {
  return stories.filter((s) => s.day >= 1 && s.day <= 30).sort((a, b) => a.day - b.day || a.place.localeCompare(b.place));
}

/** The data's authors for a story: every credit of its layers (all steps), each once, "Author (licence)". */
export function authorsLine(story: Story, modules: Record<string, OdModule>, places: Record<string, Place>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const steps = [{ place: story.place, modules: story.modules }, ...story.steps.map((st) => ({ place: st.place ?? story.place, modules: st.modules ?? story.modules }))];
  for (const st of steps) {
    const place = places[st.place];
    if (!place) continue;
    for (const id of st.modules) {
      const mod = modules[id];
      if (!mod) continue;
      for (const key of mod.credits(place)) {
        const c: Credit | undefined = place.credits[key];
        if (!c || seen.has(c.text)) continue;
        seen.add(c.text);
        out.push(`${c.text} (${c.license})`);
      }
    }
  }
  return out;
}

/** The previous and next pages in the catalogue's order. */
export function neighbours(list: Story[], id: string): { prev?: Story; next?: Story } {
  const i = list.findIndex((s) => s.id === id);
  return i < 0 ? {} : { prev: list[i - 1], next: list[i + 1] };
}

export const dayHeading = (s: Story, lang: Lang): string => `${lang === 'ro' ? 'Ziua' : 'Day'} ${String(s.day).padStart(2, '0')}/30 · ${s.challenge}`;

export type Where = '' | 'cluj-napoca' | 'manhattan' | 'other';

/** The days in a place ('' = all, 'other' = neither city) whose heading, title, challenge, place or source holds the
 *  word. */
export function filterDays(list: Story[], where: Where, word: string, lang: Lang, modules: Record<string, OdModule>, places: Record<string, Place>): Story[] {
  const w = word.trim().toLowerCase();
  return list.filter((s) => (where === '' || (where === 'other' ? s.place !== 'cluj-napoca' && s.place !== 'manhattan' : s.place === where))
    && (!w || [dayHeading(s, lang), s.title[lang], s.challenge, places[s.place]?.name[lang] ?? s.place, authorsLine(s, modules, places)[0] ?? ''].some((x) => x.toLowerCase().includes(w))));
}

