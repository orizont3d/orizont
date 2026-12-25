import { describe, expect, it } from 'vitest';
import { fillKey } from './clip-key';
import type { Manifest } from '@orizont3d/data/manifest';

// The district card is a step key whose title, labels and note carry manifest figures.
const manifest = { district_sources: { source: 's', license: 'l', extracted: 'e', count: 22, stats: { centru_n: 2782, centru_known_pct: 7.4 } } } as unknown as Manifest;

describe('fillKey', () => {
  it('fills the figures in the clip language and leaves the colours', () => {
    const k = fillKey({ title: { en: 'Centru, {district_sources.centru_n} buildings', ro: 'Centru, {district_sources.centru_n} clădiri' },
      items: [{ color: '#888', label: { en: 'Known {district_sources.centru_known_pct}%', ro: 'Știută {district_sources.centru_known_pct} %' } }] }, manifest, 'ro');
    expect(k.title.ro).toMatch(/2[ \u00a0\u202f]782/);   // RO thousands with a space
     expect(k.items![0].label.ro).toMatch(/7,4/); expect(k.items![0].color).toBe('#888');
  });
  it('a figure the manifest lacks reads "-", never a guess', () => {
    const k = fillKey({ title: { en: '{district_sources.sopor_n}', ro: '{district_sources.sopor_n}' } }, manifest, 'en');
    expect(k.title.en).toBe('-');
  });
});
