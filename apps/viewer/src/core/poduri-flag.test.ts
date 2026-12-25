import { describe, expect, it } from 'vitest';
import { PODURI_FLAG, poduriOn } from './poduri-flag';

describe('poduri flag', () => {
  it('is off by default', () => { expect(PODURI_FLAG.enabled).toBe(false); });
  it('is on only with ?f=poduri', () => {
    expect(poduriOn('')).toBe(false);
    expect(poduriOn('?f=drapare')).toBe(false);
    expect(poduriOn('?f=podurile')).toBe(false);
    expect(poduriOn('?f=poduri')).toBe(true);
    expect(poduriOn('?f=drapare,poduri')).toBe(true);
    expect(poduriOn('?f=drapare&f=poduri')).toBe(true);
  });
});
