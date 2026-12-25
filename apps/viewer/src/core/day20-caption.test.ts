import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { captionText, day20Caption } from './day20-caption';

const SENS = { sizes: Object.fromEntries([['9', 0.105332, 5.4, 5.31, 6.04], ['8', 0.737327, 10.06, 9.43, 11.01], ['7', 5.161293, 17.31, 16.03, 19.04]].map(([k, a, m, lo, hi]) => [k, {
  area_km2: a, origin_a: { cells: 10, walk_pct: 68.22, mislabelled_pct: m, peak_density_km2: 1000 }, origin_b_vertex_shift: { cells: 10, walk_pct: 68.22, mislabelled_pct: m, peak_density_km2: 1100 },
  sixteen_origins: { mislabelled_pct: { min: lo, max: hi }, peak_density_km2: { min: 1000, max: 1200 } } }])) };

describe('the honest caption from the manifest', () => {
  it('says the share that does not move, the one that does, and the grid band, in both languages', () => {
    const c = day20Caption({ sensitivity: SENS })!;
    expect(c.en.maup).toContain('68.2% of residents');
    expect(c.en.maup).toContain('at most 3.0 percentage points');
    expect(c.ro.maup).toContain('68,2 %');
    expect(captionText(c, 'en')).toContain('drawn symbols');
  });
  it('keeps only the note without a sensitivity table, and nothing without the entry (null over wrong)', () => {
    const c = day20Caption({ walk_pct: 68.2 })!;
    expect(c.en.maup).toBeNull();
    expect(c.en.note.length).toBeGreaterThan(0);
    expect(day20Caption(null)).toBeNull();
  });
  const real = resolve(__dirname, '../../../../data/cluj-napoca/manifest.json');
  it.skipIf(!existsSync(real))('reads the real manifest of Cluj-Napoca when the step has run', () => {
    const m = JSON.parse(readFileSync(real, 'utf8'));
    const st = m['park-access']?.stats;
    if (!st?.sensitivity) return;
    expect(day20Caption(st)!.en.maup).toMatch(/^68\.2% of residents/);
  });
});
