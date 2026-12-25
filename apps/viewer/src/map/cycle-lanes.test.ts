import { describe, expect, it } from 'vitest';
import { cycleLaneLayer, pxPerMetre } from './cycle-lanes';

describe('the painted cycle lanes', () => {
  it('turns metres into pixels as MapLibre draws them (512 px tiles)', () => {
    expect(1 / pxPerMetre(18.63, 46.77)).toBeCloseTo(0.132, 2);
  });
  it('only from zoom 16, offset by the data in metres', () => {
    const l = cycleLaneLayer('p/cyclelanes', '#4f9a5a', 46.77);
    expect(l.minzoom).toBe(16);
    expect(JSON.stringify(l.paint['line-offset'])).toContain('"offset"');
  });
});
