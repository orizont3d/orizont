import { describe, expect, it } from 'vitest';
import { labelFits } from './label-fit';

// 6 px a character: a fixed measure, so the rule is tested, not the browser's fonts.
const six = (t: string) => t.length * 6;

describe('labelFits', () => {
  it('fits when the text plus its padding is no wider than the segment', () => {
    expect(labelFits('13%', 24, 9, 3, six)).toBe(true); // 18 <= 24 - 6
    expect(labelFits('13%', 23, 9, 3, six)).toBe(false);
  });
  it('a long species name does not fit a narrow tile, the same name fits a wide one', () => {
    expect(labelFits('Gleditsia triacanthos', 60, 9, 3, six)).toBe(false);
    expect(labelFits('Gleditsia triacanthos', 140, 9, 3, six)).toBe(true);
  });
  it('never in a segment without room or with nothing to write', () => {
    expect(labelFits('1%', 0, 9, 3, six)).toBe(false);
    expect(labelFits('1%', 6, 9, 3, six)).toBe(false);
    expect(labelFits('', 100, 9, 3, six)).toBe(false);
  });
  it('without a canvas the estimate is 0.62 em a character', () => {
    expect(labelFits('10%', 40, 10)).toBe(true); // 18.6 <= 34
    expect(labelFits('Ginkgo biloba', 40, 10)).toBe(false);
  });
});
