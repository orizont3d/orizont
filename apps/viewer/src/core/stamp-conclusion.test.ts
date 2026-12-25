// Finish F3: the date / place stamp and the conclusion band.
import { describe, expect, it } from 'vitest';
import { cardsFor, stampText } from './series-cards-build';
import { cardsAt } from './video-timeline';
import type { Story } from './stories';

describe('the stamp of the story clock', () => {
  it('writes the date, hour and place like an index card', () => {
    expect(stampText('2026-11-13T22:00', 'Cluj-Napoca', 'ro')).toBe('13 NOIEMBRIE 2026 · 22:00 / CLUJ-NAPOCA');
    expect(stampText('2026-11-04T08:05', 'Manhattan', 'en')).toBe('4 NOVEMBER 2026 · 08:05 / MANHATTAN');
    expect(stampText(undefined, 'Cluj-Napoca', 'ro')).toBeNull();
  });
});

describe('the conclusion band', () => {
  const story = { id: 's', day: 18, challenge: 'Null', place: 'p', title: { ro: 'T', en: 'T' }, objective: { ro: 'O', en: 'O' }, theme: 'civic', modules: ['m'], t: '2026-11-18T12:00', steps: [],
    card: { conclusion: { text: { ro: 'Doar {buildings.with_height_pct}% au inaltime.', en: 'Only {buildings.with_height_pct}% have a height.' }, layer: 'buildings' } } } as unknown as Story;
  const ctx = (with_height_pct: number | null) => ({ lang: 'ro' as const, layerOf: () => 'buildings', moduleTitle: () => ({ ro: 'Cladiri', en: 'Buildings' }), placeName: () => 'Cluj-Napoca', stories: [],
    manifests: { p: { buildings: { source: 'Overture Maps', license: 'ODbL', extracted: '2026-10-24T10:00:00Z', count: 10, stats: { with_height_pct: with_height_pct } } } } as never });

  it('fills its numbers and cites the source with its date', () => {
    const c = cardsFor(story, ctx(31));
    expect(c.conclusion).toEqual({ text: 'Doar 31% au inaltime.', source: 'Sursa: Overture Maps, 24 oct. 2026' });
    expect(c.stamp).toBe('18 NOIEMBRIE 2026 · 12:00 / CLUJ-NAPOCA');
  });

  it('stays away when a number is unread (null over wrong)', () => {
    expect(cardsFor(story, ctx(null)).conclusion).toBeNull();
  });

  it('takes the last fifth of the clip, the fact ending where it starts; the stamp the first seconds', () => {
    const at = (t: number) => cardsAt(t, 20, ['fact', 'conclusion', 'stamp']);
    expect(at(19).conclusion).toBeGreaterThan(0.9);
    expect(at(12).conclusion).toBe(0);
    expect(at(19).fact).toBe(0);
    expect(at(1).stamp).toBeGreaterThan(0.9);
    expect(at(10).stamp).toBe(0);
    expect(cardsAt(19, 20, ['fact']).fact).toBeGreaterThan(0.9);
  });
});
