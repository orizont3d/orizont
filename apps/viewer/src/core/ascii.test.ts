import { describe, expect, it } from 'vitest';
import { glyphOf, RAMP } from './ascii';

describe('the city of letters', () => {
  it('maps dark to blank and bright to the densest glyph', () => {
    expect(glyphOf(0)).toBe(' ');
    expect(glyphOf(1)).toBe('@');
    expect(RAMP.indexOf(glyphOf(0.5))).toBeGreaterThan(2);
    expect(glyphOf(2)).toBe('@');
  });
});
