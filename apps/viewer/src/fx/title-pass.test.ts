import { describe, expect, it } from 'vitest';
import { TITLE_PASS, titleCardAt, titlePassAt } from './title-pass';
import { contrast } from '../core/color';
import { fxDefaults } from '../core/fx';

const look = { ...TITLE_PASS, enabled: true, text: { en: 'One city. One car park.', ro: 'Un oras. O parcare.' } };

describe('The passing title', () => {
  it('is off by default and says nothing without a text', () => {
    expect(fxDefaults().titlePass.enabled).toBe(false);
    expect(titleCardAt({ ...TITLE_PASS, enabled: true }, 1, 'en')).toBeNull();
  });
  it('fades in, holds, fades out, closing its tracking up to 0.04 em', () => {
    expect(titleCardAt(look, 0, 'en')).toBeNull();
    const mid = titleCardAt(look, 1.2, 'en')!;
    expect(mid.opacity).toBeCloseTo(1, 6);
    expect(mid.text).toBe('One city. One car park.');
    expect(titleCardAt(look, 0.3, 'en')!.spacing).toBeGreaterThan(titleCardAt(look, 2.0, 'en')!.spacing);
    expect(titleCardAt(look, 2.2, 'en')!.spacing).toBeCloseTo(0.04, 6);
    expect(titleCardAt(look, 3, 'en')).toBeNull();
    expect(titleCardAt(look, 1.2, 'ro')!.text).toBe('Un oras. O parcare.');
  });
  it('holds its final spacing under reduced motion, on the step\'s clock', () => {
    expect(titleCardAt(look, 0.3, 'en', true)!.spacing).toBe(0.04);
    const story = { steps: [{ duration: 4, fx: {} }, { duration: 6, fx: { titlePass: look } }] } as never;
    expect(titlePassAt(story, 2, 'en')).toBeNull();
    expect(titlePassAt(story, 5.2, 'en')!.opacity).toBeCloseTo(1, 6);
  });
  it('keeps white on its band at AA over a white map (band 62 % of #060a10)', () => {
    const band = Math.round(255 * 0.38 + 6 * 0.62), mix = `#${[band, Math.round(255 * 0.38 + 10 * 0.62), Math.round(255 * 0.38 + 16 * 0.62)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    expect(contrast('#ffffff', mix)).toBeGreaterThanOrEqual(4.5);
  });
});
