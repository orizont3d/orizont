// The buildings-on-a-slope flag (core/slope-buildings-flag.ts) is off unless the link asks for it with ?f=cladiri-panta.
import { describe, expect, it } from 'vitest';
import { SLOPE_BUILDINGS_FLAG, slopeBuildingsOn } from './slope-buildings-flag';

describe('slope buildings flag', () => {
  it('is off by default', () => { expect(SLOPE_BUILDINGS_FLAG.enabled).toBe(false); });
  it('is on only with ?f=cladiri-panta', () => {
    expect(slopeBuildingsOn('')).toBe(false);
    expect(slopeBuildingsOn('?f=drapare')).toBe(false);
    expect(slopeBuildingsOn('?f=cladiri-panta')).toBe(true);
    expect(slopeBuildingsOn('?f=drapare,cladiri-panta')).toBe(true);
  });
});
