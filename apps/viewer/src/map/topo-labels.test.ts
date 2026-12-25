// The sheet's labels read on the dense city: their ink against the cream halo they stand on >= 4.5:1.
import { describe, expect, it } from 'vitest';
import { LABEL_HALO, LABEL_INK, LABEL_WATER } from './topo-labels';

const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
describe('the topographic sheet labels', () => {
  it('ink and water names keep 4.5:1 against their halo', () => {
    expect(contrast(LABEL_INK, LABEL_HALO)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(LABEL_WATER, LABEL_HALO)).toBeGreaterThanOrEqual(4.5);
  });
});
