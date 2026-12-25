// The water names' faces (F25): both EB Garamond files the map declares are shipped (OFL, self-hosted), and the look
// asks for spaced capitals on seas and lakes with the atlas blue on a light theme.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WATER_FONT_FACES } from './streets';
import { fxDefaults } from '../core/fx';

describe('water names', () => {
  it('ships every face it declares', () => {
    for (const faces of Object.values(WATER_FONT_FACES)) for (const f of faces) {
      const file = f.url.replace(/^.*\/fonts\//, 'public/fonts/');
      expect(existsSync(new URL(`../../${file}`, import.meta.url)), file).toBe(true);
    }
    expect(existsSync(new URL('../../public/fonts/ebgaramond/OFL.txt', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../../public/fonts/caveat/OFL.txt', import.meta.url))).toBe(true);
  });
  it('sets seas and lakes in spaced capitals of the upright face, rivers in the italic, the atlas blue by day', () => {
    const w = fxDefaults().waterLabels;
    expect(w.caps).toBe(true);
    expect(w.capsFont).toBe('EB Garamond Medium');
    expect(w.font).toBe('EB Garamond Italic');
    expect(w.capsSpacing).toBeGreaterThan(w.letterSpacing);
    expect(w.lightColor).toBe('#084e81');
  });
});
