// The one hex parser: long and short forms, null for what is not a hex colour.
import { describe, expect, it } from 'vitest';
import { contrast, luminance, parseHex } from './color';

describe('parseHex', () => {
  it('reads the long and the short form', () => {
    expect(parseHex('#0b6f86')).toEqual([11, 111, 134]);
    expect(parseHex(' fff ')).toEqual([255, 255, 255]);
  });
  it('gives null for names and functional colours', () => {
    expect(parseHex('red')).toBeNull();
    expect(parseHex('rgba(0,0,0,0.5)')).toBeNull();
    expect(parseHex('#12345')).toBeNull();
  });
});

describe('WCAG luminance and contrast', () => {
  it('black 0, white 1, and the known ratios', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#fff')).toBeCloseTo(1, 10);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 10);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 10);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2); // the lightest grey that passes AA on white
  });
  it('not a hex colour: no luminance, no ratio', () => {
    expect(luminance('rgba(0,0,0,1)')).toBeNull();
    expect(contrast('red', '#fff')).toBeNaN();
  });
});
