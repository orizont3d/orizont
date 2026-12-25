import { describe, expect, it } from 'vitest';
import { ATTRIBUTION, NO_DATA_FILL, RAMPS, checkRamp, outlineFor, rampColors } from './ramps';

describe('ramps', () => {
  it('are attributed and every color is a hex', () => {
    expect(ATTRIBUTION).toContain('Apache License 2.0');
    for (const r of RAMPS) for (const c of r.stops) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });
  for (const def of RAMPS) {
    for (const n of [3, 4, 5, 6, 7]) {
      it(`${def.id} with ${n} classes: ordered, neighbors apart (also for color-blind viewers), 3:1 outlines, no-data distinct`, () => {
        const c = rampColors(def, n);
        expect(c).toHaveLength(n);
        const r = checkRamp(c, def.kind);
        expect(r.problems).toEqual([]);
        expect(r.ok).toBe(true);
      });
    }
  }
  it('7 classes are the published ColorBrewer colors', () => { expect(rampColors(RAMPS[0], 7)).toEqual(RAMPS[0].stops); });
  it('the check fails what it should: two near-equal neighbors, a reversed order, mid-gray against its outline', () => {
    expect(checkRamp(['#336699', '#346a9a', '#3a74a6']).problems.join(' ')).toContain('apart');
    expect(checkRamp(['#eff3ff', '#084594', '#9ecae1']).ordered).toBe(false);
    expect(checkRamp(['#ffffff', '#bdbdbd'], 'sequential').noDataDistinct).toBe(false);
  });
  it('picks a dark outline on light fills and a white one on dark fills, each at 3:1 or better', () => {
    expect(outlineFor('#eff3ff').outline).toBe('#14171a');
    expect(outlineFor('#084594').outline).toBe('#ffffff');
    expect(outlineFor('#7f7f7f').contrast).toBeGreaterThanOrEqual(3);
    expect(NO_DATA_FILL).toBe('#bdbdbd');
  });
});
