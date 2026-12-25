// The glyphs drift inside their box and band, the same at the same time.
import { describe, expect, it } from 'vitest';
import { FLOATING_GLYPHS, glyphAt } from './floating-glyphs';

describe('the floating glyphs', () => {
  it('stay in their box and height band', () => {
    for (let i = 0; i < 80; i++) for (let t = 0; t < 120; t += 11) { const g = glyphAt(i, t, FLOATING_GLYPHS); expect(Math.abs(g.x)).toBeLessThanOrEqual(FLOATING_GLYPHS.box / 2); expect(g.z).toBeGreaterThan(FLOATING_GLYPHS.low - 11); expect(g.z).toBeLessThan(FLOATING_GLYPHS.high + 11); expect(g.tw).toBeGreaterThanOrEqual(0.2); }
    expect(glyphAt(5, 9.1, FLOATING_GLYPHS)).toEqual(glyphAt(5, 9.1, FLOATING_GLYPHS));
  });
});
