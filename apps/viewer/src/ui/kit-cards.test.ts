import { describe, expect, it } from 'vitest';
import { kitCardAt, kitCardBox, kitCardSizes } from './kit-cards';
import type { Manifest } from '@orizont3d/data/manifest';

describe('the kit\'s opening and takeaway cards', () => {
  const m = { green: { count: 1, stats: { year_a_n_now: 744 } } } as unknown as Manifest;
  const card = { kind: 'takeaway' as const, items: [{ value: '{green.year_a_n_now}', label: { en: 'areas', ro: 'zone' } }, { value: '{green.nope}', label: { en: 'x', ro: 'x' } }], at: 0.5, to: 5 };
  it('fades in and out, and is hidden outside its window', () => {
    expect(kitCardAt({ ...card, items: [card.items[0]] }, 0.2, 8, m, 'en')).toBeNull();
    const mid = kitCardAt({ ...card, items: [card.items[0]] }, 2.5, 8, m, 'en')!;
    expect(mid.alpha).toBe(1);
    expect(mid.items![0].value).toBe('744');
    expect(kitCardAt({ ...card, items: [card.items[0]] }, 6, 8, m, 'en')).toBeNull();
  });
  it('a figure that cannot be read hides the whole card (null over wrong)', () => {
    expect(kitCardAt(card, 2.5, 8, m, 'en')).toBeNull();
  });
  it('the sizes: the labels and the dek never under 18 px at 1080p, and the panel stays inside the safe area', () => {
    const z = kitCardSizes(1920, 1080);
    expect(z.label).toBeGreaterThanOrEqual(18); expect(z.dek).toBeGreaterThanOrEqual(18);
    const b = kitCardBox(1920, 1080, '16x9', 300);
    expect(b.w).toBeLessThanOrEqual(0.62 * 1920 + 1e-6); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.w).toBeLessThanOrEqual(1920);
    const t = kitCardBox(1080, 1920, '9x16', 500);
    expect(t.w).toBeLessThanOrEqual(0.88 * 1080 + 1e-6);
  });
});
