import { describe, expect, it } from 'vitest';
import { SENSOR_SPHERES, sphereRadius } from './sensor-spheres';

describe('real sensors as translucent spheres', () => {
  it('grows with the measured value and draws nothing without one', () => {
    const a = sphereRadius(4, SENSOR_SPHERES)!, b = sphereRadius(25, SENSOR_SPHERES)!;
    expect(b).toBeGreaterThan(a);
    expect(sphereRadius(0, SENSOR_SPHERES)).toBe(SENSOR_SPHERES.base);
    expect(sphereRadius(null, SENSOR_SPHERES)).toBeNull();
    expect(sphereRadius(Number.NaN, SENSOR_SPHERES)).toBeNull();
  });
});
