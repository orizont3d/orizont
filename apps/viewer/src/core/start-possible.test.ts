// The "places where one could be made" count is read, never written: the index's own row count or the build's
// places without a story; anything else is null and nothing is shown.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearPossibleCache, loadPossible, POSSIBLE_NOTE, possibleFromIndex, possibleFromPlaces, possibleText, startCountText } from './start-possible';

const here = dirname(fileURLToPath(import.meta.url));
const res = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

describe('the count of places a story could be made in', () => {
  beforeEach(() => clearPossibleCache());

  it('is the row count of the index summary, and null for anything that is not a whole positive number', () => {
    expect(possibleFromIndex({ source: 'GeoNames cities500', rows: 237588, shards: [] })).toBe(237588);
    for (const bad of [null, undefined, {}, { rows: '237588' }, { rows: 0 }, { rows: -3 }, { rows: 1.5 }, { rows: NaN }, 'x', []]) expect(possibleFromIndex(bad)).toBeNull();
  });

  it('or the places of the build without a story', () => {
    const stories = [{ place: 'a', day: 1 }, { place: 'a', day: 2 }, { place: 'b', day: 0 }];
    expect(possibleFromPlaces(['a', 'b', 'c'], stories)).toBe(2);
    expect(possibleFromPlaces([], stories)).toBe(0);
  });

  it('asks our own data host once, for the index summary only', async () => {
    const asked: string[] = [];
    const fetcher = (async (u: string) => { asked.push(u); return res({ rows: 12 }); }) as unknown as typeof fetch;
    expect(await loadPossible((p) => `https://data.example/${p}`, fetcher)).toBe(12);
    expect(await loadPossible((p) => `https://data.example/${p}`, fetcher)).toBe(12);
    expect(asked).toEqual(['https://data.example/data/geonames/index.json']);
  });

  it('a missing or broken file gives null, never a number, and can be asked again', async () => {
    const notFound = (async () => res(null, false)) as unknown as typeof fetch;
    expect(await loadPossible((p) => p, notFound)).toBeNull();
    const down = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await loadPossible((p) => p, down)).toBeNull();
    const html = (async () => ({ ok: true, json: async () => { throw new SyntaxError('<'); } })) as unknown as typeof fetch;
    expect(await loadPossible((p) => p, html)).toBeNull();
    expect(await loadPossible((p) => p, (async () => res({ rows: 7 })) as unknown as typeof fetch)).toBe(7);
  });

  it('says it in plain words, in both languages, with the number formatted (with a way to make one: live generation or Add your city)', () => {
    expect(possibleText(237588, 'en', true)).toBe('237,588 places where one could be made');
    expect(possibleText(1, 'en', true)).toBe('1 place where one could be made');
    expect(possibleText(237588, 'ro', true)).toBe('237.588 de locuri unde s-ar putea face una');
    expect(possibleText(12, 'ro', true)).toBe('12 locuri unde s-ar putea face una');
    expect(possibleText(1, 'ro', true)).toBe('1 loc unde s-ar putea face una');
    expect(startCountText(22, 237588, 'en', true)).toBe('22 map stories · 237,588 places where one could be made');
    expect(startCountText(22, null, 'en')).toBe('22 map stories');
    for (const t of [possibleText(5, 'en'), POSSIBLE_NOTE.geonames.en, POSSIBLE_NOTE.places.en]) expect(t).not.toMatch(/possible|template|tier/i);
  });

  it('L11: without a way to make one (the launch), the number says what the search does, never "could be made"', () => {
    expect(possibleText(237588, 'en')).toBe('Search any of 237,588 places');
    expect(possibleText(1, 'en')).toBe('Search 1 place');
    expect(possibleText(237588, 'ro')).toBe('Caută oricare dintre cele 237.588 de locuri');
    expect(possibleText(12, 'ro')).toBe('Caută oricare dintre cele 12 locuri');
    expect(possibleText(1, 'ro')).toBe('Caută 1 loc');
    expect(startCountText(22, 237588, 'en')).toBe('22 map stories · Search any of 237,588 places');
    for (const l of ['en', 'ro'] as const) expect(possibleText(5, l, false)).not.toMatch(/could be made|s-ar putea face/);
  });

  it('the note names the source and its licence', () => {
    for (const lang of ['en', 'ro'] as const) expect(POSSIBLE_NOTE.geonames[lang]).toContain('GeoNames, CC BY 4.0');
  });

  it('the number shipped with the data is the one the pipeline wrote (never a constant in the code)', () => {
    for (const f of ['./start-possible.ts', './globe-f2-flag.ts', '../ui/HomeStart.tsx', '../app/use-start-possible.ts']) expect(readFileSync(join(here, f), 'utf8')).not.toMatch(/\b\d{3}[.,\s]?\d{3}\b/);
  });
});
