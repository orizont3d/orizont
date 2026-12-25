import { describe, expect, it } from 'vitest';
import { GLOW, SOLAR } from '../../../../modules/energie/index.ts';
import { oklab, parseHex, simulateCvd } from './color';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('the energy colours', () => {
  it('the day theme: the lines and the roofs at 3:1 or more on #f3ead6, in the same hues as at night', () => {
    expect(contrast(GLOW.light, '#f3ead6')).toBeGreaterThanOrEqual(3);
    expect(contrast(SOLAR.light, '#f3ead6')).toBeGreaterThanOrEqual(3);
    expect(GLOW.dark).toBe('#ffd166');
  });

  it('the night roofs in a muted gold like the pulses halo, apart from the lines yellow (normal and deuteranopia) and 3:1 on the night ground', () => {
    expect(SOLAR.dark).toBe('#dcb562');
    expect(contrast(SOLAR.dark, '#040e14')).toBeGreaterThanOrEqual(3);
    const lit = (h: string) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(h.slice(i, i + 2), 16) / 255 + 0.03) * 0.82 * 255)).map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('');
    const dE = (a: string, b: string) => { const A = oklab(parseHex(a)!), B = oklab(parseHex(b)!); return 100 * Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const cvd = (h: string) => '#' + simulateCvd(h, 'deuteranopia')!.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    // as drawn: the roof's top under the white night light (about x 0.82), the line at its own colour
    expect(dE(lit(SOLAR.dark), GLOW.dark)).toBeGreaterThan(15);
    expect(dE(cvd(lit(SOLAR.dark)), cvd(GLOW.dark))).toBeGreaterThan(15);
  });

  it('the hero roof slab under the panels (#59626d) apart from the gold, 3:1 or more', () => {
    expect(contrast(SOLAR.dark, '#59626d')).toBeGreaterThanOrEqual(3);
  });

  it('the buildings light blue by day (#a9c4e0), the gold apart by its hue (OKLab dE over 12 as drawn)', () => {
    const lit = (h: string) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(h.slice(i, i + 2), 16) / 255 + 0.03) * 0.82 * 255)).map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('');
    const dE = (a: string, b: string) => { const A = oklab(parseHex(a)!), B = oklab(parseHex(b)!); return 100 * Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    expect(dE(lit(SOLAR.dark), lit('#a9c4e0'))).toBeGreaterThan(12);
    expect(contrast(lit('#a9c4e0'), '#040e14')).toBeGreaterThanOrEqual(3);
  });
});
