// The buildings' rise on the clip's clock: none on a step without it, the progress eased after the delay.
import { describe, expect, it } from 'vitest';
import { buildingRiseAt, onBuildingRise, setBuildingRise } from './building-rise';

const s = { steps: [{ duration: 4, fx: {} }, { duration: 6, fx: { extrusionRise: { seconds: 3, delay: 0.5 } } }, { duration: 2 }] } as never;
describe('the buildings rising', () => {
  it('null off the step; 0 before the delay; eased to 1 over the seconds; 1 after', () => {
    expect(buildingRiseAt(s, 1)).toBeNull();
    expect(buildingRiseAt(s, 4.2)).toBe(0);
    expect(buildingRiseAt(s, 4.5 + 1.5)).toBeCloseTo(0.5, 9);
    expect(buildingRiseAt(s, 9)).toBe(1);
    expect(buildingRiseAt(s, 11)).toBeNull();
  });
  it('the map hears each change once, and the current value when it registers', () => {
    const got: (number | null)[] = [];
    setBuildingRise(0.3);
    onBuildingRise((k) => got.push(k));
    setBuildingRise(0.3); setBuildingRise(0.6); setBuildingRise(null);
    expect(got).toEqual([0.3, 0.6, null]);
    onBuildingRise(null);
  });
});
