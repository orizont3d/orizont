import { describe, expect, it } from 'vitest';
import { MODULE_CHECKS_FLAG, moduleChecksOn } from './module-checks-flag';

describe('the module checks notice flag', () => {
  it('is off without ?f=verificari-module, for every visitor', () => {
    expect(moduleChecksOn('')).toBe(false);
    expect(moduleChecksOn('?story=01-copacii-cluj')).toBe(false);
    expect(moduleChecksOn('?f=acces')).toBe(false);
    expect(moduleChecksOn('?f=verificari')).toBe(false);
  });
  it('is on with the flag, alone or in a list', () => {
    expect(MODULE_CHECKS_FLAG).toBe('verificari-module');
    expect(moduleChecksOn('?f=verificari-module')).toBe(true);
    expect(moduleChecksOn('?f=acces,verificari-module')).toBe(true);
    expect(moduleChecksOn('?f=acces&f=verificari-module')).toBe(true);
  });
});
