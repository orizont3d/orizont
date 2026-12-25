import { describe, expect, it } from 'vitest';
import { dataBytes, subjectCount, weightLine } from './weight';
import type { Manifest } from '@orizont3d/data/manifest';

const layer = (count: number) => ({ source: 'x', license: 'x', extracted: '2026-10-29', count, stats: {} });
const layerOf = (id: string) => ({ copaci: 'trees', 'cladiri-3d': 'buildings', relief: 'terrain' } as Record<string, string>)[id];

describe('the clip\'s weight', () => {
  it('writes only what was counted, in the language of the clip, and never a frame rate', () => {
    const trees = { n: 98712, noun: { ro: 'copaci', en: 'trees' } };
    expect(weightLine({ count: trees, bytes: 6_240_000 }, 'ro')).toBe('98.712 copaci · 6,2 MB date');
    expect(weightLine({ count: trees, bytes: 820_000 }, 'en')).toBe('98,712 trees · 820 KB of data');
    expect(weightLine({ count: null, bytes: null }, 'en')).toBeNull();
    expect(weightLine({ count: null, bytes: 6_240_000 }, 'en')).toBe('6.2 MB of data');
    for (const lang of ['ro', 'en'] as const) expect(weightLine({ count: trees, bytes: 6_240_000 }, lang)).not.toMatch(/FPS|laptop/);
  });

  it('puts "de" in Romanian from 20 on, but not after 01-19', () => {
    const n = (x: number) => weightLine({ count: { n: x, noun: { ro: 'copaci', en: 'trees' } } }, 'ro');
    expect(n(5881)).toBe('5.881 de copaci');
    expect(n(19)).toBe('19 copaci');
    expect(n(101)).toBe('101 copaci');
    expect(n(98712)).toBe('98.712 copaci');
    expect(n(45176)).toBe('45.176 de copaci');
    expect(n(1200)).toBe('1.200 de copaci');
  });

  it('counts the day\'s subject: the story\'s main module, else its chart, never the buildings by default', () => {
    const manifest = { trees: layer(98712), buildings: layer(45176), terrain: layer(1) } as unknown as Manifest;
    // The trees, though the place has buildings too.
    expect(subjectCount({ modules: ['copaci'], steps: [{ chart: 'trees.species_known' }] }, manifest, layerOf)).toEqual({ n: 98712, noun: { ro: 'copaci', en: 'trees' } });
    expect(subjectCount({ modules: ['copaci', 'relief'], steps: [] }, { trees: layer(5881) } as unknown as Manifest, layerOf)?.n).toBe(5881);
    // A buildings day.
    expect(subjectCount({ modules: ['cladiri-3d'], steps: [] }, manifest, layerOf)?.noun.en).toBe('buildings');
    // The relief has no count to say: the chart's layer, else nothing (the line keeps the data alone).
    expect(subjectCount({ modules: ['relief'], steps: [{}, { chart: 'trees.mapped_by_year' }] }, manifest, layerOf)?.noun.en).toBe('trees');
    expect(subjectCount({ modules: ['relief'], steps: [] }, manifest, layerOf)).toBeNull();
    expect(subjectCount({ modules: ['copaci'], steps: [] }, null, layerOf)).toBeNull();
  });

  it('sums the data, and gives up when a server hides a size', () => {
    const tile = (name: string, n: number) => ({ name, encodedBodySize: n, transferSize: n + 300 });
    expect(dataBytes([tile('https://x/data/cluj/buildings.pmtiles', 1000), tile('https://x/app.js', 9999), tile('https://t/tiles/1/2/3.pbf', 500)])).toBe(1500);
    expect(dataBytes([tile('https://x/data/a.json', 1000), { name: 'https://r2/data/b.pmtiles', encodedBodySize: 0, transferSize: 0 }])).toBeNull();
    expect(dataBytes([tile('https://x/app.js', 10)])).toBeNull();
  });
});
