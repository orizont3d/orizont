// Every preset over its theme keeps WCAG AA (D8): the map's ink on its background, the UI text on the base surface,
// the accents at 3:1 (the same thresholds as the themes' schema test).
import { describe, expect, it } from 'vitest';
import { presets, themeAsShown } from './config';
import { contrast } from './color';

const TEXT = ['text-primary', 'text-secondary', 'text-muted'];
const GRAPHIC = ['accent-primary', 'accent-graphic', 'accent-secondary', 'sun', 'system', 'positive', 'warning', 'danger', 'focus'];

describe('presets keep AA', () => {
  const names = Object.keys(presets);
  it('there are presets to check', () => expect(names.length).toBeGreaterThan(0));
  for (const key of names) it(key, () => {
    const [theme, preset] = key.split('/');
    const t = themeAsShown(theme, preset);
    expect(contrast(t.palette.ink, t.palette.bg), 'ink on bg').toBeGreaterThanOrEqual(4.5);
    const ui = t.ui ?? {};
    for (const k of TEXT) if (ui[k]) expect(contrast(ui[k], ui['surface-base']), k).toBeGreaterThanOrEqual(4.5);
    for (const k of GRAPHIC) if (ui[k]?.startsWith('#')) expect(contrast(ui[k], ui['surface-base']), k).toBeGreaterThanOrEqual(3);
  });
});
