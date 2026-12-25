import { describe, expect, it } from 'vitest';
import { travelForKey, travelModes } from './travel-modes';

describe('the travel bar', () => {
  it('keeps the keys fixed: 1 on foot, 2 car, 3 bicycle, 4 plane', () => {
    expect(travelModes(true, true).map((m) => `${m.key}${m.id}`)).toEqual(['1walk', '2car', '3bike', '4plane']);
  });
  it('leaves out what the place lacks, without moving the other keys', () => {
    expect(travelModes(false).map((m) => `${m.key}${m.id}`)).toEqual(['2car', '4plane']);
    expect(travelForKey('3', false, false)).toBeNull();
    expect(travelForKey('3', false, true)).toBe('bike');
    expect(travelForKey('4', false)).toBe('plane');
    expect(travelForKey('1', true)).toBe('walk');
    expect(travelForKey('5', true, true)).toBeNull();
  });
});
