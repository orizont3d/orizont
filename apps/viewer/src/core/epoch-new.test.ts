import { describe, expect, it } from 'vitest';
import { newWindow } from './epoch-new';

const E = [1975, 1980, 1985, 1990];

describe('new since the step before', () => {
  it('hatches the epoch just reached, nothing at the first one or without a year', () => {
    expect(newWindow(E, undefined)).toBeNull();
    expect(newWindow(E, 1975)).toBeNull();
    expect(newWindow(E, 1985)).toEqual([1980, 1985]);
    // While the counter runs between two epochs, the last one reached stays hatched.
    expect(newWindow(E, 1987.4)).toEqual([1980, 1985]);
    expect(newWindow(E, 1970)).toBeNull();
  });
});
