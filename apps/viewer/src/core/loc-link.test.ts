import { describe, expect, it } from 'vitest';
import { formatLoc, locOf, locText, parseLoc } from './loc-link';

describe('?loc=<lat>,<lon>', () => {
  it('reads latitude then longitude and rounds to', () => {
    expect(parseLoc('46.7712,23.5923')).toEqual({ lat: 46.7712, lon: 23.5923 });
    expect(parseLoc('46.77123456,23.59234999')).toEqual({ lat: 46.7712, lon: 23.5923 });
    expect(parseLoc(' -33.9 , 151.2 ')).toEqual({ lat: -33.9, lon: 151.2 });
    expect(parseLoc('0,0')).toEqual({ lat: 0, lon: 0 });
    expect(parseLoc('-90,180')).toEqual({ lat: -90, lon: 180 });
  });
  it('a value that is not a point on the globe is null, never guessed', () => {
    for (const bad of [null, undefined, '', '46.77', '46.77,', ',23.59', '46.77,23.59,5', '90.0001,0', '0,180.0001', '-91,0', 'abc,def', '4e1,2', '+46,23', '46,77;23,59', 'NaN,NaN', '46.77 23.59', '1234,5'])
      expect(parseLoc(bad), String(bad)).toBeNull();
    expect(locOf(Number.NaN, 0)).toBeNull();
    expect(locOf(0, Number.POSITIVE_INFINITY)).toBeNull();
  });
  it('one point has one link: always, no negative zero', () => {
    expect(formatLoc({ lat: 46.7712, lon: 23.5923 })).toBe('46.7712,23.5923');
    expect(formatLoc({ lat: 46.5, lon: -0.00001 })).toBe('46.5000,0.0000');
    expect(parseLoc('-0.00001,-0')).toEqual({ lat: 0, lon: 0 });
    for (const s of ['46.7712,23.5923', '-33.8568,151.2153', '0.0000,-179.9999']) expect(formatLoc(parseLoc(s)!)).toBe(s);
  });
  it('the point as words carries the hemisphere, not a sign', () => {
    expect(locText({ lat: 46.7712, lon: 23.5923 })).toBe('46.7712° N, 23.5923° E');
    expect(locText({ lat: -33.8568, lon: -70.6 })).toBe('33.8568° S, 70.6000° W');
  });
});
