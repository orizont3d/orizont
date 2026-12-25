// The blades only on a close view of the park; the lawn and the kerb stay on a far one.
import { describe, expect, it } from 'vitest';
import { GRASS_BLADES_MIN_PX, grassBladesShown } from './grass-layer';

describe('the grass layer gate', () => {
  it('no blades while the park spans fewer than GRASS_BLADES_MIN_PX pixels (the evening zoom out)', () => {
    expect(GRASS_BLADES_MIN_PX).toBeGreaterThan(50);
    expect(grassBladesShown(-1)).toBe(false); expect(grassBladesShown(20)).toBe(false);
    expect(grassBladesShown(GRASS_BLADES_MIN_PX)).toBe(true); expect(grassBladesShown(Infinity)).toBe(true);
  });
});
