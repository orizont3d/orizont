// The comparison strip: one dot per city with data, the chosen city as a large hollow circle with its name, the median
// as a dashed line, the same values in a table beside it; cities without data counted, never drawn; no rank.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StripCompare } from './StripCompare';
import type { IndicatorMeta, ProfilesIndex } from '../core/city-profile';

const meta = { id: 'd08.green_space_ha', label: { ro: 'Spații verzi (INS)', en: 'Green space (INS)' }, unit: 'ha' } as IndicatorMeta;
const index: ProfilesIndex = {
  schema: 'profiles-index/1', generated: 'now', catalog_version: 1,
  units: [{ kind: 'uat', id: '1', name: 'A' }, { kind: 'uat', id: '2', name: 'B' }, { kind: 'uat', id: '3', name: 'C' }, { kind: 'uat', id: '4', name: 'D' }],
  indicators: { 'd08.green_space_ha': { year: 2025, n_with_data: 3, values: { 1: 100, 2: 300, 3: 200, 4: null } } },
};
const html = (unit: string) => renderToStaticMarkup(createElement(StripCompare, { meta, index, unitId: unit, lang: 'en' }));

describe('StripCompare', () => {
  it('draws the cities with data, the chosen one hollow and named, the median dashed at its value', () => {
    const h = html('3');
    expect(h.match(/class="cp-strip-dot"/g)).toHaveLength(2);
    expect(h).toMatch(/<circle cx="320" cy="44" r="9" class="cp-strip-chosen">/);   // 200 is the middle of 100..300
    expect(h).toMatch(/<line x1="320" x2="320"[^>]*class="cp-strip-median"/);
    expect(h).toContain('C 200');
    expect(h).toContain('median 200');
    expect(h).toContain('3 of 4 cities have data');
  });
  it('lists the same values in the table, the chosen city said in words, the missing city absent', () => {
    const h = html('1');
    expect(h).toContain('A (this city)');
    expect(h.match(/<tr>/g)?.length).toBe(1 + 3);
    expect(h).not.toContain('>D<');
  });
  it('says only the count when no city has data', () => {
    const empty = { ...index, indicators: { 'd08.green_space_ha': { year: null, n_with_data: 0, values: { 1: null } } } };
    expect(renderToStaticMarkup(createElement(StripCompare, { meta, index: empty, unitId: '1', lang: 'ro' }))).toContain('0 din 4 orașe au date');
  });
});
