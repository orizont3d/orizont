import { describe, expect, it } from 'vitest';
import { bandAllowed, missingSources } from './dev-data-check';

describe('dev-data-check: the missing sources of a place are named, never silent', () => {
  it('names only the local sources the server does not serve; remote and declared-absent ones are not asked', async () => {
    const asked: string[] = [];
    const head = async (u: string) => { asked.push(u); return !u.includes('gone'); };
    const r = await missingSources({ a: { url: 'data/x/here.pmtiles' }, b: { url: 'data/x/gone.geojson' }, c: { url: 'https://e.org/t.pmtiles' }, d: { url: 'data/x/later.json', absent: 'not built yet' }, e: undefined }, head);
    expect(r).toEqual([{ source: 'b', url: 'data/x/gone.geojson' }]);
    expect(asked).toHaveLength(2);
  });
});

describe('dev-data-check: the band never reaches a video', () => {
  it('is off on an export, a cut, a still, a check, or while exporting; on in a plain visit', () => {
    for (const q of ['?story=27-copaci-lipsa-cluj&export=1', '?cut=tiktok', '?p=1&story=x', '?verify=1', '?glcensus=1']) expect(bandAllowed(q), q).toBe(false);
    expect(bandAllowed('?story=27-copaci-lipsa-cluj', true)).toBe(false);
    expect(bandAllowed('?story=27-copaci-lipsa-cluj')).toBe(true);
  });
});
