// The two camps keep their contrast on the card they are drawn on: 4.5:1 as text (WCAG 1.4.3), so 3:1 as a mark
// (1.4.11) too; the card's text keeps 4.5:1; the asphalt and the green stay apart for a red-green reader (their
// luminance differs, not only their hue).
import { describe, expect, it } from 'vitest';
import { CAMPS_DARK, CAMPS_LIGHT, campsFor, cardOpaque } from './camps';
import { contrast, inkFor, luminance } from './common';

describe('the two camps of story 8', () => {
  for (const [name, camps, dark] of [['dark', CAMPS_DARK, true], ['light', CAMPS_LIGHT, false]] as const) {
    it(`${name} card: every camp readable as text on it, the text too`, () => {
      const card = cardOpaque(dark);
      for (const [k, c] of Object.entries(camps)) expect(contrast(c, card), k).toBeGreaterThanOrEqual(4.5);
      expect(contrast(inkFor(dark ? '#10141a' : '#f0ece4').text, card)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${name} card: asphalt and green told apart by lightness, not only hue`, () => {
      const a = luminance(camps.asphalt), g = luminance(camps.green);
      expect(Math.abs(a - g) / Math.max(a, g)).toBeGreaterThan(0.12);
    });
  }
  it('the camps follow the map: dark map, dark card', () => {
    expect(campsFor('#1d2433')).toBe(CAMPS_DARK);
    expect(campsFor('#efe9df')).toBe(CAMPS_LIGHT);
    expect(campsFor(undefined)).toBe(CAMPS_DARK);
  });
});
