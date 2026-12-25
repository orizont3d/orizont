import { describe, expect, it } from 'vitest';
import { DRAPE_FLAG, drapeOn } from './drape-flag';

describe('drape flag', () => {
  it('is off by default', () => { expect(DRAPE_FLAG.enabled).toBe(false); });
  it('is on only with ?f=drapare', () => {
    expect(drapeOn('')).toBe(false);
    expect(drapeOn('?f=acces')).toBe(false);
    expect(drapeOn('?f=drapare')).toBe(true);
    expect(drapeOn('?f=acces,drapare')).toBe(true);
  });
});
