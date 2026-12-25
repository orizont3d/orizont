// N1: the provenance card: sources with their tier, the layer's tier is its least free source, the one-line form.
import { describe, expect, it } from 'vitest';
import { provenance, provenanceLine } from './provenance';
import type { Place } from './types';

const place = { credits: { osm: { text: 'OpenStreetMap', license: 'ODbL-1.0', tier: 'A' }, utcn: { text: 'UTCN', license: 'study', tier: 'B' }, x: { text: 'X', license: '?' } } } as unknown as Place;

describe('provenance', () => {
  it('lists the sources with their tier and takes the least free one for the layer', () => {
    const p = provenance({ credits: () => ['osm', 'utcn'] } as never, place, 'en', '2026-10-12T08:00:00Z', 63);
    expect(p.sources.map((s) => s.tier)).toEqual(['A', 'B']);
    expect(p.tier).toBe('B');
    expect(p.extracted).toBe('2026-10-12');
    expect(provenanceLine(p, 'en')).toBe('Source: OpenStreetMap (A), UTCN (B) · 2026-10-12 · 63% known');
  });
  it('treats a source without a tier as D, says when it is a model, and gives the limits in the language asked', () => {
    const p = provenance({ credits: () => ['x'], simulation: { ro: ['a', 'b', 'c'], en: ['a', 'b', 'c'] }, limits: { ro: 'fara inaltimi', en: 'no heights' } } as never, place, 'ro');
    expect(p.tier).toBe('D'); expect(p.model).toBe(true); expect(p.limits).toBe('fara inaltimi');
    expect(provenanceLine(p, 'ro')).toBe('Sursă: X (D) · model');
  });
});
