// The controlled questions, read by fixed rules.
import { describe, expect, it } from 'vitest';
import { answer, findPlace, parse, plainDashes, rule, suggest, type Entry } from './ask';

const g: Entry[] = [
  ['Piața Mihai Viteazu', 23.588854, 46.773956, 'square'],
  ['Piața Unirii', 23.591053, 46.769182, 'square'],
  ['Dealul Cetățuia', 23.579282, 46.775161, 'hill'],
  ['Mihai Viteazul', 23.589611, 46.774261, 'sight'],
  ['Strada Unirii', 23.622442, 46.768328, 'street'],
];

describe('reading a question', () => {
  it('reads the example of the brief', () => {
    const p = parse('cate scoli sunt la 10 minute de mers de Piata Mihai Viteazu', 'ro', g);
    expect(p.ok && [p.q.kind.id, p.q.metres, p.q.minutes, p.q.place[0]]).toEqual(['school', 750, 10, 'Piața Mihai Viteazu']);
  });

  it('reads English, metres, kilometres and the longest kind', () => {
    const a = parse('how many museums within 500 m of Piata Unirii', 'en', g);
    expect(a.ok && [a.q.kind.id, a.q.metres, a.q.minutes, a.q.place[0]]).toEqual(['museum', 500, null, 'Piața Unirii']);
    const b = parse('unde sunt scoli si gradinite la 1,5 km de cetatuia', 'ro', g);
    expect(b.ok && [b.q.kind.id, b.q.metres, b.q.place[0]]).toEqual(['schools', 1500, 'Dealul Cetățuia']);
  });

  it('asks for what is missing, never guesses', () => {
    expect(parse('cate sunt la 10 minute de Piata Unirii', 'ro', g)).toEqual({ ok: false, missing: 'kind' });
    expect(parse('cate scoli de Piata Unirii', 'ro', g)).toEqual({ ok: false, missing: 'distance' });
    expect(parse('cate scoli la 10 minute', 'ro', g)).toEqual({ ok: false, missing: 'place' });
    expect(parse('cate scoli la 10 minute de Atlantida', 'ro', g)).toEqual({ ok: false, missing: 'unknown-place', heard: 'atlantida' });
  });

  it('finds a place by its whole name first, then by its start', () => {
    expect(findPlace('unirii', g)?.[0]).toBe('Piața Unirii');
    expect(findPlace('mihai viteazul', g)?.[0]).toBe('Mihai Viteazul');
    expect(findPlace('xy', g)).toBeNull();
  });
});

describe('answering and saying the rule', () => {
  it('counts the places of the kind within the distance, nearest first', () => {
    const p = parse('cate scoli sunt la 10 minute de Piata Unirii', 'ro', g);
    if (!p.ok) throw new Error('not parsed');
    const hits = answer(p.q, [
      { id: 'a', name: 'Liceul Bathory', kind: 'school', at: [23.5896, 46.7735] },
      { id: 'b', name: 'Gradinita', kind: 'kindergarten', at: [23.5911, 46.7695] },
      { id: 'c', name: 'Departe', kind: 'school', at: [23.62, 46.78] },
      { id: 'd', name: 'Aproape', kind: 'school', at: [23.5912, 46.7695] },
    ]);
    expect(hits.map((h) => h.id)).toEqual(['d', 'a']);
    expect(rule(p.q, 'ro')).toBe('Regula: școli = OSM amenity=school; distanța = 10 minute x 75 m pe minut (4,5 km/h) = 750 m în linie dreaptă; pe străzi drumul e mai lung; de la "Piața Unirii" (punctul lui din gazetteer-ul OSM).');
  });

  it('suggests the next part of the grammar', () => {
    expect(suggest('cate sc', 'ro', g)).toEqual(['cate școli și grădinițe', 'cate școli']);
    expect(suggest('cate scoli', 'ro', g)[1]).toBe('cate scoli la 10 minute de mers de');
    expect(suggest('cate scoli la 10 minute de mers de', 'ro', g)).toEqual(['cate scoli la 10 minute de mers de Piața Mihai Viteazu', 'cate scoli la 10 minute de mers de Piața Unirii']);
    expect(suggest('cate scoli la 10 minute de mers de uni', 'ro', g)).toEqual(['cate scoli la 10 minute de mers de Piața Unirii', 'cate scoli la 10 minute de mers de Strada Unirii']);
  });
});

// With the Cluj data built: the brief's example answers from the real gazetteer and schools.
import { existsSync, readFileSync } from 'node:fs';
const dir = new URL('../../../../data/cluj-napoca/', import.meta.url);
describe.skipIf(!existsSync(new URL('gazetteer.json', dir)))('the example on the Cluj data', () => {
  it('finds the square and the schools around it', () => {
    const gaz = JSON.parse(readFileSync(new URL('gazetteer.json', dir), 'utf8')) as Entry[];
    const fc = JSON.parse(readFileSync(new URL('services.geojson', dir), 'utf8'));
    const p = parse('cate scoli sunt la 10 minute de mers de Piata Mihai Viteazu', 'ro', gaz);
    if (!p.ok) throw new Error(`not parsed: ${p.missing}`);
    expect(p.q.place[0]).toBe('Piața Mihai Viteazu');
    const hits = answer(p.q, fc.features.map((f: { properties: { id: string; name: string | null; kind: string }; geometry: { coordinates: [number, number] } }) => ({ ...f.properties, at: f.geometry.coordinates })));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.kind === 'school' && h.m <= 750)).toBe(true);
  });
});

describe('plainDashes: the gazetteer as shown', () => {
  it('writes an OSM long dash as a plain hyphen and keeps the rest of the row', () => {
    const raw = [['Times Square\u201342nd Street', -73.98, 40.75, 'station'], ['Piața Unirii', 23.59, 46.77, 'square']];
    expect(plainDashes(raw)).toEqual([['Times Square-42nd Street', -73.98, 40.75, 'station'], ['Piața Unirii', 23.59, 46.77, 'square']]);
  });
  it('finds the station by the name typed either way (the lookup folds both)', () => {
    const shown = plainDashes([['Times Square\u201342nd Street', -73.98, 40.75, 'station']])!;
    expect(findPlace('Times Square-42nd Street', shown)?.[0]).toBe('Times Square-42nd Street');
    expect(findPlace('times square 42nd street', shown)?.[0]).toBe('Times Square-42nd Street');
  });
  it('is null for a missing file', () => {
    expect(plainDashes(null)).toBeNull();
  });
});
