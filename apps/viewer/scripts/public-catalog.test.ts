// The data globs of the public build: the foreign places, the held stories and themes as negative patterns.
import { describe, expect, it } from 'vitest';
import { withoutForeign } from './public-catalog.ts';

describe('withoutForeign', () => {
  it('extends a glob with a nested type argument by the left-out names', () => {
    const code = "const t = import.meta.glob<Partial<Theme> & { id: string }>('../../../../themes/*/theme.json', { eager: true });";
    expect(withoutForeign(code, [], [], ['old'])).toBe(`const t = import.meta.glob<Partial<Theme> & { id: string }>(${JSON.stringify(['../../../../themes/*/theme.json', '!../../../../themes/old/theme.json'])}, { eager: true });`);
    const places = "import.meta.glob<Place>('../../../../places/*/place.json')";
    expect(withoutForeign(places, ['far'])).toBe(`import.meta.glob<Place>(${JSON.stringify(['../../../../places/*/place.json', '!../../../../places/far/place.json'])})`);
  });

  it('stays fast on a long broken type argument', () => {
    const code = `import.meta.glob<<>${'<<>'.repeat(30)}`;
    const t0 = performance.now();
    expect(withoutForeign(code, ['far'])).toBe(code);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
