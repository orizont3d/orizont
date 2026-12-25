// The missing-trees layer is EXPLORATORY and says so, rests on three tier A sources (so the commercial build may offer
// it), draws a one-family ramp whose lightness runs one way (color-vision safe) with a second cue in the width, lists
// the same segments as a table, and keeps no dash in its texts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import mod from '../../../../modules/copaci-lipsa/index';
import { inProfile } from './profile';

const place = JSON.parse(readFileSync(new URL('../../../../places/cluj-napoca/place.json', import.meta.url), 'utf8'));
const theme = (mode: 'light' | 'dark') => ({ mode, palette: { bg: mode === 'light' ? '#ffffff' : '#101114', ink: '#111', accent: '#c00', ramp: [] } }) as never;

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const feat = (p: Record<string, unknown>, layer = 'od:copaci-lipsa') => ({ layer: { id: layer }, properties: p }) as never;

describe('the missing-trees module', () => {
  it('is offered by Cluj-Napoca on its own source, in both builds (tier A credits)', () => {
    expect(place.modules).toContain('copaci-lipsa');
    expect(place.sources['missing-trees'].url).toBe('data/cluj-napoca/missing-trees.pmtiles');
    for (const k of mod.credits(place)) expect(place.credits[k].tier, k).toBe('A');
    expect(inProfile(mod, place, 'public')).toBe(true);
    expect(inProfile(mod, place, 'commercial')).toBe(true);
  });

  it('says it is exploratory, a model, and names the limits and the weights as a design choice', () => {
    expect(mod.notice?.en).toMatch(/EXPLORATORY/);
    expect(mod.notice?.ro).toMatch(/EXPLORATORIU/);
    expect(mod.certainty).toBe('foreseeable');
    expect(mod.simulation?.en.join(' ')).toMatch(/design choice/);
    expect(mod.limits?.en).toMatch(/2018-2020/);
  });

  it('colors the classes with a ramp whose lightness runs one way, in light and dark', () => {
    for (const mode of ['light', 'dark'] as const) {
      const colors = mod.legend(theme(mode)).map((l) => l.color);
      expect(colors).toHaveLength(3); // Three classes shown
      const L = colors.map(lum);
      const sign = Math.sign(L[2] - L[0]);
      for (let i = 1; i < 3; i++) expect(Math.sign(L[i] - L[i - 1]), `${mode} step ${i}`).toBe(sign);
    }
    const layers = mod.layers(theme('light')) as unknown as { id: string; paint: Record<string, unknown> }[];
    expect(layers.map((l) => l.id)).toEqual(['copaci-lipsa-casing', 'copaci-lipsa']);
    expect(JSON.stringify(layers[1].paint['line-width'])).toContain('cls'); // the width carries the class too
  });

  it('lists each segment once, highest score first, with the same figures as the map', () => {
    const rows = mod.rows([
      feat({ id: 'w/1-0', name: 'Strada A', hw: 'residential', len: 90, canopy: 4, trees: 0, sun: 95, score: 91, cls: 4, pr: 97 }),
      feat({ id: 'w/1-0', name: 'Strada A', hw: 'residential', len: 90, canopy: 4, trees: 0, sun: 95, score: 91, cls: 4, pr: 97 }),
      feat({ id: 'w/1-0', name: 'Strada A' }, 'od:copaci-lipsa-casing'),
      feat({ id: 'w/2-0', name: 'Strada B', hw: 'primary', len: 60, canopy: 40, trees: 3, sun: 50, score: 12, cls: 0, pr: 20 }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['w/1-0', 'w/2-0']);
    const t = mod.listView(rows, 'en');
    expect(t.rows.map((r) => [r.label, r.kind, r.score])).toEqual([['Strada A', 'residential street', 91], ['Strada B', 'primary road', 12]]);
    expect(t.columns.map((c) => c.key)).toEqual(['label', 'kind', 'score', 'canopy', 'trees', 'sun', 'len']);
    const s = mod.stats(rows);
    expect(s.map((x) => x.value)).toEqual([2, 0.2, 0.1, 40, 95]);
    expect(mod.distribution?.(rows, theme('dark'), 'en').map((d) => d.value)).toEqual([60, 90]);
    expect(mod.story(s, place, 'en')).toMatch(/exploratory/);
    expect(mod.fullList?.file).toBe('missing-trees-list.json');
  });

  it('has no em or en dash in any text', () => {
    const text = JSON.stringify([mod.title, mod.question, mod.notice, mod.simulation, mod.limits, mod.legend(theme('light')), mod.listView([], 'ro'), mod.fullList?.caption, mod.story([], place, 'ro'), mod.story([], place, 'en')]);
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});
