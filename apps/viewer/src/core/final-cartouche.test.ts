import { describe, expect, it } from 'vitest';
import { finalCartouche, mapDate, northLine, scaleRange } from './final-cartouche';
import { stories } from './stories';
import { places } from './config';
import { clipStory } from './video-timeline';
import { roundRatio, scaleRatio } from './scale';

const top = { cam: [23.59, 46.77, 13, 0, 0] }, tilted = { cam: [23.59, 46.77, 16, -25, 60] }, globe = { cam: [23.59, 46.77, 2.5, 0, 0] };

describe('the final frame\'s cartouche', () => {
  it('the date of the map in words, in both languages; nothing for no date', () => {
    expect(mapDate('2026-11-05T12:00', 'en')).toBe('5 November 2026');
    expect(mapDate('2026-11-05T12:00', 'ro')).toBe('5 noiembrie 2026');
    expect(mapDate(undefined, 'en')).toBe('');
    expect(mapDate('2026-13-05', 'en')).toBe('');
  });
  it('the scales come from the cameras, largest first, the globe views left out', () => {
    const a = roundRatio(scaleRatio(46.77, 16)), b = roundRatio(scaleRatio(46.77, 13));
    expect(scaleRange([top, tilted, globe], 'en')).toBe(`1:${a.toLocaleString('en-US')} to 1:${b.toLocaleString('en-US')}`);
    expect(scaleRange([top], 'ro')).toBe(`1:${String(b).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`);
    expect(scaleRange([globe], 'en')).toBe('');
    expect(scaleRange([{ cam: [0, 0, 8, 0, 0], projection: 'globe' }], 'en')).toBe('');
  });
  it('north up only when no view is turned', () => {
    expect(northLine([top], 'en')).toBe('north up');
    expect(northLine([top, tilted], 'en')).toMatch(/turns with the camera/);
    expect(northLine([top, tilted], 'ro')).toMatch(/se rotește/);
    expect(northLine([{ cam: [0, 0, 10, 360, 0] }], 'en')).toBe('north up');
  });
  it('area, subject and date in the title; scale, north and projection under it', () => {
    const c = finalCartouche({ title: { en: 'Trees put on the map by people', ro: 'Copacii puși pe hartă de oameni' }, t: '2026-11-01T21:00' }, [top, tilted], 'Cluj-Napoca', 'en');
    expect(c.title).toBe('Cluj-Napoca · Trees put on the map by people · 1 November 2026');
    expect(c.lines).toHaveLength(2);
    expect(c.lines[0]).toMatch(/^Scale 1:[\d,]+ to 1:[\d,]+, at the frame's center$/);
    expect(c.lines[1]).toBe('North turns with the camera (the arrow on the frame) · Web Mercator (EPSG:3857), the globe at the end');
  });
  it('what cannot be read is left out, not guessed', () => {
    const c = finalCartouche({ title: { en: 'A', ro: 'A' } }, [globe], 'Cluj-Napoca', 'ro');
    expect(c.title).toBe('Cluj-Napoca · A');
    expect(c.lines).toEqual(['Nordul sus · Web Mercator (EPSG:3857), globul la final']);
  });
  it('three parts in its title, no long dash, both languages', () => {
    for (const s of stories.filter((x) => x.day >= 1 && x.day <= 30)) for (const lang of ['en', 'ro'] as const) {
      const c = finalCartouche(s, clipStory(s).steps, places[s.place].name[lang], lang);
      expect(c.title.split(' · ').length, s.id).toBeGreaterThanOrEqual(3);
      expect(`${c.title} ${c.lines.join(' ')}`, s.id).not.toMatch(/[\u2013\u2014]/);
      expect(c.lines.length, s.id).toBeGreaterThanOrEqual(1);
    }
  });
});
