// The Story's cartouche (zone / subject / date / source) and its one ornament, a basil leaf drawn as a single line,
// 24 px, in the map's ink; the photo's credit under its caption.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import type { Manifest } from '@orizont3d/data/manifest';
import { TASTE_INK, TASTE_STRING } from '../core/taste-palette';
import { BASIL_PATH, Basil, cartoucheRows, photoCredit, type StoryCartoucheSpec } from './StoryCartouche';

const spec: StoryCartoucheSpec = { zone: { en: 'Cluj-Napoca', ro: 'Cluj-Napoca' }, subject: { en: 'Where the city eats', ro: 'Unde mănâncă orașul' }, source: { en: 'OpenStreetMap contributors (ODbL)', ro: 'Contribuitorii OpenStreetMap (ODbL)' }, dateOf: 'food-access', ornament: 'basil' };

describe('the Story\'s cartouche', () => {
  it('has four rows, zone / subject / date / source, the date from the manifest (never typed)', () => {
    const m = { 'food-access': { source: 's', license: 'l', extracted: '2026-11-22T16:15:48Z', count: 1, stats: {} } } as unknown as Manifest;
    expect(cartoucheRows(spec, m, 'en').map((r) => [r.key, r.value])).toEqual([['zone', 'Cluj-Napoca'], ['subject', 'Where the city eats'], ['date', '22 Nov 2026'], ['source', 'OpenStreetMap contributors (ODbL)']]);
    expect(cartoucheRows(spec, m, 'ro')[2].value).toBe('22 nov. 2026');
    expect(cartoucheRows(spec, null, 'en')[2].value).toBe('-');
    expect(JSON.stringify(spec)).not.toMatch(/\d{4}/);
  });
  it('carries ONE ornament: a basil leaf as a single line, 24 px, in the ink, with no fill', () => {
    expect(BASIL_PATH.match(/M/g)).toHaveLength(1);   // one pen stroke: the stem, the two edges, the midrib
    expect(BASIL_PATH).not.toMatch(/[Zz]/);
    for (const n of BASIL_PATH.match(/-?\d+(\.\d+)?/g)!.map(Number)) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(24); }
    const svg = renderToStaticMarkup(<Basil />);
    expect(svg.match(/<path/g)).toHaveLength(1);
    expect(svg).toContain('width="24"'); expect(svg).toContain('height="24"'); expect(svg).toContain('fill="none"');
    expect(svg).toContain(`stroke="${TASTE_INK}"`);
    expect(svg).toContain('aria-hidden="true"');
  });
  it('is square, ruled at 1 px in the ink, and keeps the string\'s red out', () => {
    const css = readFileSync(new URL('./StoryCartouche.styles.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.story-cartouche \{[^}]*border: 1px solid #2B3A42;[^}]*border-radius: 0;/);
    expect(css.toUpperCase()).not.toContain(TASTE_STRING);
  });
  it('credits a Commons photo with its author and license; photos made by the project carry no separate credit', () => {
    const base = { id: 'a', file: 'f', w: 1, h: 1, lng: null, lat: null, caption: { en: 'x', ro: 'x' } };
    expect(photoCredit({ ...base, own: false, author: 'Chainwit.', license: 'CC BY 4.0' }, 'en')).toBe('Photo: Chainwit. / Wikimedia Commons, CC BY 4.0');
    expect(photoCredit({ ...base, own: false, author: 'Julie Kertesz', license: 'CC BY 2.0' }, 'ro')).toBe('Foto: Julie Kertesz / Wikimedia Commons, CC BY 2.0');
    expect(photoCredit({ ...base, own: true }, 'en')).toBeNull();
  });
});
