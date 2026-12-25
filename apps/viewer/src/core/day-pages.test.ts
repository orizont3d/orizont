import { describe, expect, it } from 'vitest';
import { authorsLine, catalogueStories, dayDate, dayHeading, neighbours } from './day-pages';
import type { OdModule } from './module';
import type { Story } from './stories';
import type { Place } from './types';

const st = (id: string, day: number, place = 'a', modules = ['m1']) => ({ id, day, place, challenge: 'Points', modules, steps: [] }) as unknown as Story;
const places = { a: { credits: { osm: { text: 'OpenStreetMap contributors', license: 'ODbL-1.0' }, ghsl: { text: 'GHSL', license: 'CC BY 4.0' } } } } as unknown as Record<string, Place>;
const modules = { m1: { credits: () => ['osm'] }, m2: { credits: () => ['ghsl', 'osm'] } } as unknown as Record<string, OdModule>;

describe('the catalogue of the 30 days', () => {
  it('dates day N of the campaign 26', () => {
    expect(dayDate(1)).toBe('2026-11-01');
    expect(dayDate(30)).toBe('2026-11-30');
  });

  it('keeps the campaign days in order and leaves tours out', () => {
    expect(catalogueStories([st('b', 2), st('t', 0), st('a', 1), st('c', 2, 'z')]).map((s) => s.id)).toEqual(['a', 'b', 'c']);
  });

  it('credits every author of the story layers once, in the first line', () => {
    const s = { ...st('a', 1), steps: [{ modules: ['m2'] }] } as unknown as Story;
    expect(authorsLine(s, modules, places)).toEqual(['OpenStreetMap contributors (ODbL-1.0)', 'GHSL (CC BY 4.0)']);
  });

  it('links the neighbours and writes the heading', () => {
    const list = [st('a', 1), st('b', 2), st('c', 3)];
    expect(neighbours(list, 'b')).toEqual({ prev: list[0], next: list[2] });
    expect(dayHeading(list[1], 'ro')).toBe('Ziua 02/30 · Points');
  });
});
