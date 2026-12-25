import { describe, expect, it } from 'vitest';
import { counterClockwise, profileFor, ringFor, setRoadProfiles } from './road-profile';

describe('one width for the street', () => {
  setRoadProfiles([{ at: [23.5535, 46.7662], r: 220, cls: 'secondary', width: 17.4, lanes: [1.6, 4.8] }], [{ at: [23.5507189, 46.7656592], r: 8.84, hw: 3.5 }]);
  it('gives the stretch its width and lanes, by class and reach', () => {
    expect(profileFor('secondary', [[23.553, 46.766], [23.554, 46.7664]])?.width).toBe(17.4);
    expect(profileFor('tertiary', [[23.553, 46.766], [23.554, 46.7664]])).toBeUndefined();
    expect(profileFor('secondary', [[23.56, 46.77], [23.561, 46.771]])).toBeUndefined();
  });
  it('knows the ring ways and turns them counter-clockwise', () => {
    const cw: [number, number][] = [[23.550643, 46.765721], [23.550611, 46.765688], [23.550605, 46.765662]];
    expect(ringFor(cw)).toBeDefined();
    expect(ringFor([[23.553, 46.766], [23.554, 46.7664]])).toBeUndefined();
    const at: [number, number] = [23.5507189, 46.7656592];
    const ccw = counterClockwise(cw, at);
    expect(counterClockwise(ccw, at)).toBe(ccw);
  });
});
