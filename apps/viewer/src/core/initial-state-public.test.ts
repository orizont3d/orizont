// The public build's first visit: a plain visit opens on the globe; a link with a place or a story keeps its own
// state (never a plain visit); a full build keeps opening a plain visit on its default place's map.
import { describe, expect, it } from 'vitest';
import { plainVisit, plainVisitOpensMap } from './initial-state';
import { readState } from './url-state';

describe('the first visit', () => {
  it('public: an empty address stays on the globe (not turned into a map)', () => {
    expect(plainVisit('')).toBe(true);
    expect(plainVisitOpensMap('', true)).toBe(false);
    expect(readState('', { place: 'cluj-napoca', theme: 'noapte' }).home).toBe(true);
  });

  it('private: a plain visit still opens on the default place\'s map', () => {
    expect(plainVisitOpensMap('', false)).toBe(true);
    expect(plainVisitOpensMap('?home=1', false)).toBe(false);
  });

  it('?place= and ?story= are not plain visits and do not open the globe, in either build', () => {
    for (const q of ['?place=cluj-napoca', '?place=manhattan&theme=noapte', '?story=01-copacii-cluj']) {
      expect(plainVisit(q)).toBe(false);
      expect(readState(q, { place: 'cluj-napoca', theme: 'noapte' }).home).toBeFalsy();
    }
  });
});
