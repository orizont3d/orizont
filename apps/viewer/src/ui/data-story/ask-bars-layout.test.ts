// The bars card's source line never touches a bar or its value, in every format, the card as tall as its content.
import { describe, expect, it } from 'vitest';
import { barsLayout } from './ask-field';

describe('the two bars\' card, laid out from its content', () => {
  for (const [w, h] of [[1920, 1080], [2560, 1440], [1080, 1350], [1080, 1920]] as const) {
    it(`${w} x ${h}: the source under the last bar and its value, with a gap, inside the card`, () => {
      const px = Math.min(w, h) / 40;
      const L = barsLayout(px, 2);
      const last = L.rows[1], valueBottom = last.bar + px * 1.05 * 1.25;
      expect(L.source).toBeGreaterThanOrEqual(Math.max(last.bar + L.barH, valueBottom) + px * 0.3);
      expect(L.rows[1].label).toBeGreaterThanOrEqual(L.rows[0].bar + L.barH + px * 0.3);
      expect(L.height).toBeGreaterThan(L.source + px * 0.66);
    });
  }
});
