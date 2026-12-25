import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../core/public-build', () => ({ PUBLIC: true }));
const { DayPages } = await import('./DayPages');
const { catalogueStories } = await import('../core/day-pages');
const { stories } = await import('../core/stories');

describe('a story page in the public build (L2)', () => {
  const s = catalogueStories(stories)[0]!;
  for (const lang of ['en', 'ro'] as const) {
    it(`${lang}: the story's title is the h1, Play leads into Story at step 1, the sources come after it`, () => {
      const html = renderToStaticMarkup(<DayPages id={s.id} lang={lang} />);
      expect(html).toMatch(new RegExp(`<h1>${s.title[lang].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;').replace(/"/g, '&quot;')}</h1>`));
      expect(html).toContain(`story=${s.id}&amp;s=1`);
      expect(html.indexOf(lang === 'en' ? 'Play the story' : 'Pornește povestea')).toBeLessThan(html.indexOf(lang === 'en' ? 'The data sources' : 'Sursele datelor'));
      expect(html).not.toMatch(/Day \d+|\/ 30|the day's map|All days|Ziua|harta zilei|Toate zilele/);
    });
    // "More map stories" is the place's open Stories list with this story focused, as "← Stories" is
    it(`${lang}: "More map stories" opens the place's Stories list, the story focused in it`, () => {
      const html = renderToStaticMarkup(<DayPages id={s.id} lang={lang} />);
      expect(html).toContain(`href="?place=${s.place}&amp;open=stories&amp;from-story=${s.id}${lang === 'en' ? '&amp;l=en' : ''}"`);
    });
  }
});
