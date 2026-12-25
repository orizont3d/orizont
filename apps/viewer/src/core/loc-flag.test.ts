import { describe, expect, it } from 'vitest';
import { LOC_FLAG, LOC_FLAG_ID, locOn } from './loc-flag';

describe('the instant-point flag', () => {
  it('is off for a visitor without the flag', () => {
    expect(LOC_FLAG.enabled).toBe(false);
    expect(locOn('')).toBe(false);
    expect(locOn('?loc=46.77,23.59')).toBe(false);
    expect(locOn('?f=cascada')).toBe(false);
    expect(locOn('?f=location')).toBe(false);
  });
  it('?f=loc turns it on, alone or in a list', () => {
    expect(LOC_FLAG_ID).toBe('loc');
    expect(locOn('?f=loc')).toBe(true);
    expect(locOn('?f=cascada,loc')).toBe(true);
    expect(locOn('?f=cascada&f=loc')).toBe(true);
  });
  it('On for every visitor of the public build, with or without the flag', () => {
    expect(locOn('', true)).toBe(true);
    expect(locOn('?place=cluj-napoca', true)).toBe(true);
    expect(locOn('?f=loc', true)).toBe(true);
    expect(locOn('', false)).toBe(false);
  });
});
