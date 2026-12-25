// `loc=<lat>,<lon>` in the link, read only with `?f=loc` (off for every visitor).
import { describe, expect, it } from 'vitest';
import { readState, writeState } from './url-state';

const defaults = { place: 'cluj-napoca', theme: 'civic' };

describe('?loc= in the link', () => {
  it('without the flag it is not read: the state is the one of before', () => {
    expect(readState('?loc=46.7712,23.5923', defaults)).toEqual(readState('', defaults));
    expect(readState('?place=cluj-napoca&loc=46.7712,23.5923', defaults)).toEqual(readState('?place=cluj-napoca', defaults));
    expect(readState('?f=cascada&loc=46.7712,23.5923', defaults).loc).toBeUndefined();
  });
  it('with ?f=loc a point is read, rounded to; the start screen stays until the point is opened', () => {
    const s = readState('?f=loc&loc=46.77123456,23.59234999', defaults);
    expect(s.loc).toEqual({ lat: 46.7712, lon: 23.5923 });
    expect(s.home).toBe(true);
    expect(readState('?f=howto,loc&loc=-33.8568,151.2153', defaults).loc).toEqual({ lat: -33.8568, lon: 151.2153 });
  });
  it('a value that is not a point is dropped', () => {
    for (const bad of ['91,0', '0,181', 'cluj', '46.77', '46.77,23.59,1', '']) expect(readState(`?f=loc&loc=${bad}`, defaults).loc, bad).toBeUndefined();
  });
  it('the link keeps the point, the comma readable; no loc, no parameter', () => {
    expect(writeState({ place: 'cluj-napoca', theme: 'civic', modules: [], view: 'map', home: true, loc: { lat: 46.7712, lon: 23.5 } })).toBe('?home=1&loc=46.7712,23.5000');
    expect(writeState({ place: 'loc-n46.7712-e23.5000', theme: 'civic', modules: [], view: 'map', loc: { lat: 46.7712, lon: 23.5 } })).toBe('?place=loc-n46.7712-e23.5000&theme=civic&loc=46.7712,23.5000');
    expect(writeState({ place: 'cluj-napoca', theme: 'civic', modules: [], view: 'map' })).toBe('?place=cluj-napoca&theme=civic');
  });
});
