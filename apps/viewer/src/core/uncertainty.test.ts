import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { certaintyOf, scaled, UNCERTAINTY } from './uncertainty';
import type { OdModule } from './module';
import type { Place } from './types';

const place = { credits: { osm: { text: 'OSM', license: 'ODbL', tier: 'A' }, nc: { text: 'X', license: 'NC', tier: 'B' }, unk: { text: 'Y', license: '?' } } } as unknown as Place;
const mod = (credits: string[], simulation = false) => ({ credits: () => credits, simulation: simulation ? { ro: ['', '', ''], en: ['', '', ''] } : undefined }) as unknown as OdModule;
const on = { ...UNCERTAINTY, enabled: true };

describe('uncertainty as transparency', () => {
  it('off: drawn as before', () => expect(certaintyOf(mod(['unk']), place, UNCERTAINTY)).toEqual({ k: 1, reason: null }));
  it('the weakest source decides; a source without a level counts as D; a model is an estimate', () => {
    expect(certaintyOf(mod(['osm']), place, on)).toEqual({ k: 1, reason: null });
    expect(certaintyOf(mod(['osm', 'nc']), place, on)).toEqual({ k: 0.85, reason: 'B' });
    expect(certaintyOf(mod(['osm', 'unk']), place, on)).toEqual({ k: 0.55, reason: 'D' });
    expect(certaintyOf(mod(['osm'], true), place, on)).toEqual({ k: 0.6, reason: 'estimated' });
  });
  it('the opacity scaled as valid style: numbers, zoom curves (outputs scaled), other expressions wrapped', () => {
    expect(scaled(0.8, 0.5)).toBe(0.4);
    expect(scaled(undefined, 0.5)).toBe(0.5);
    const curve = ['interpolate', ['linear'], ['zoom'], 10, 0.2, 14, 0.9];
    expect(scaled(curve, 0.5)).toEqual(['interpolate', ['linear'], ['zoom'], 10, 0.1, 14, 0.45]);
    expect(scaled(['step', ['zoom'], 0, 12, 1], 0.5)).toEqual(['step', ['zoom'], 0, 12, 0.5]);
    expect(scaled(['get', 'o'], 0.5)).toEqual(['*', ['get', 'o'], 0.5]);
    const layers = [curve, ['step', ['zoom'], 0, 12, 1], ['get', 'o']].map((v, i) => ({ id: `l${i}`, type: 'fill', source: 's', 'source-layer': 'x', paint: { 'fill-opacity': scaled(v, 0.5) } }));
    expect(validateStyleMin({ version: 8, sources: { s: { type: 'vector', tiles: ['https://e.org/{z}/{x}/{y}.pbf'] } }, layers } as never)).toEqual([]);
  });
});

describe('the smoky edges', () => {
  it('blurs lines and dots in proportion to the doubt, nothing at full certainty', async () => {
    const { edgeSmoke: smokeOf } = await import('./uncertainty');
    expect(smokeOf('line', 1)).toBeNull();
    expect(smokeOf('line', 0.55)).toEqual({ prop: 'line-blur', value: 3.6 });
    expect(smokeOf('circle', 0.6)).toEqual({ prop: 'circle-blur', value: 0.8 });
    expect(smokeOf('fill', 0.5)).toBeNull();
  });
});

import { ownMarkOf as ownMarkOf27 } from './uncertainty';
describe('a chart dek that says "estimated" marks the step itself', () => {
  it('in both languages, else not', () => {
    expect(ownMarkOf27({ chartDek: { en: 'Street length per class (estimated)', ro: 'Kilometri pe clasă (estimat)' } })).toBe('chartDek');
    expect(ownMarkOf27({ chartDek: { en: 'Street length per class', ro: 'Kilometri pe clasă' } })).toBeNull();
  });
});

import { modelNoteOf as modelNoteOf27 } from './uncertainty';
describe('a model module at opacity 0 on the step adds no model note', () => {
  it('hidden: no note; shown: the note', () => {
    expect(modelNoteOf27({ modules: ['m'], opacity: { m: 0 } }, [], () => true, 'en')).toBe('');
    expect(modelNoteOf27({ modules: ['m'], opacity: { m: 1 } }, [], () => true, 'en')).not.toBe('');
  });
});
