// The sheet's fade on the clip's clock: none off the step, from `from` to `to` after the delay.
import { describe, expect, it } from 'vitest';
import { sheetFadeAt } from './sheet-fade';

const s = { steps: [{ duration: 3 }, { duration: 5, fx: { sheetFade: { seconds: 2, delay: 1, from: 0, to: 0.9 } } }, { duration: 2 }] } as never;
describe('the sheet fading in', () => {
  it('null off the step; from before the delay; eased to `to`; `to` after', () => {
    expect(sheetFadeAt(s, 1)).toBeNull();
    expect(sheetFadeAt(s, 3.5)).toBe(0);
    expect(sheetFadeAt(s, 5)).toBeCloseTo(0.45, 9);
    expect(sheetFadeAt(s, 7.5)).toBeCloseTo(0.9, 9);
    expect(sheetFadeAt(s, 9)).toBeNull();
  });
});
