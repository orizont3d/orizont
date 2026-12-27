import { describe, expect, it } from 'vitest';
import { drawsBorder } from './country-border';
import { endingEaseOf, endingFlyOf, flyOutPadding } from './ending';
import { GLIDE, EASE } from './ease';
import { DEFAULT_ENDING, hasEnding, lineOutOf } from './story-ending';

describe('a clip\'s ending: one default, the story\'s own fields over it', () => {
  it('a day ends on its end card; none without a day, or when the story asks for none', () => {
    expect(hasEnding({ day: 2 })).toBe(true); expect(hasEnding({ day: 2, clip: { ending: 'cut' } })).toBe(true);
    expect(hasEnding({ day: 0 })).toBe(false); expect(hasEnding({ clip: { ending: 'cut' } })).toBe(false); expect(hasEnding({ day: 2, clip: { ending: 'none' } })).toBe(false);
  });
  it('the fly-out and the last line are the same on every day', () => {
    for (const day of [1, 4, 30]) { expect(endingFlyOf({ day })).toBe(DEFAULT_ENDING.fly); expect(lineOutOf({ day })).toBe(DEFAULT_ENDING.lineOut); }
    expect(endingFlyOf({ clip: { endingFly: 3.5 } })).toBe(3.5); expect(lineOutOf({ clip: { lineOut: 0 } })).toBe(0);
    expect(endingEaseOf({ day: 1 })).toBe(GLIDE); expect(endingEaseOf({ clip: { endingFly: 2.5 } })).toBe(EASE.inOut);
  });
  it('the country is outlined round a place in it, unless the story turns it off', () => {
    expect(drawsBorder({ place: 'cluj-napoca' })).toBe(true);
    expect(drawsBorder({ place: 'cluj-napoca', clip: { border: false } })).toBe(false);
    expect(drawsBorder({ place: 'nowhere' })).toBe(false);
  });
  it('the map\'s padding leaves from the reader\'s own', () => {
    const pad = { top: 40, bottom: 10 }, from = { top: 0, bottom: 300, left: 0, right: 0 };
    expect(flyOutPadding(pad, 0, (x) => x, from)).toEqual(from);
    expect(flyOutPadding(pad, 1, (x) => x, from)).toEqual({ top: 40, bottom: 10, left: 0, right: 0 });
    expect(flyOutPadding(pad, 0.5, (x) => x)).toEqual({ top: 20, bottom: 5, left: 0, right: 0 });
  });
});
