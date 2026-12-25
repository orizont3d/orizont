// The sky and light presets of the "No rules" mode: dawn, noon, golden hour (the default), overcast, night. A
// preset is a look, recorded as invented under its own rule; nothing else of a fill changes with it.
import { describe, expect, it } from 'vitest';
import { FILL_KINDS_ALL, RULE_METHOD, SKY_LABEL, SKY_PRESET, SKY_PRESETS, SKY_RULE, inventedList, isSkyPreset, noRulesFill, provenanceJson, skyOf, withSky, type NrInput } from './no-rules';
import { fromMeters } from './scene-trees';
import type { Box } from '../three/diorama-grid';

const O: [number, number] = [23.5872, 46.779];
const at = (x: number, y: number) => fromMeters(x, y, O);
const BOX: Box = [at(-250, -250)[0], at(-250, -250)[1], at(250, 250)[0], at(250, 250)[1]];
const input = (): NrInput => ({ box: BOX, buildings: [], greens: [], trees: [], parkings: [], streets: [{ id: 's', cls: 'primary', coords: [at(-240, 0), at(240, 0)] }] });

describe('No rules: the sky presets', () => {
  it('five presets, golden hour the default; each has a label, a rule and a method that says it is not the weather', () => {
    expect([...SKY_PRESETS]).toEqual(['dawn', 'noon', 'golden-hour', 'overcast', 'night']);
    expect(SKY_PRESET).toBe('golden-hour'); expect(SKY_RULE['golden-hour']).toBe('sky-preset/v1');
    expect(new Set(Object.values(SKY_RULE)).size).toBe(5);
    for (const k of SKY_PRESETS) { expect(SKY_LABEL[k].length).toBeGreaterThan(2); expect(RULE_METHOD[SKY_RULE[k]]).toMatch(/not the real weather or hour$/); expect(RULE_METHOD[SKY_RULE[k]].toLowerCase()).toContain(SKY_LABEL[k].toLowerCase()); }
    expect(isSkyPreset('night')).toBe(true); expect(isSkyPreset('storm')).toBe(false); expect(isSkyPreset(undefined)).toBe(false);
  });
  it('a fill starts with golden hour; another preset changes the sky record alone', () => {
    const fill = noRulesFill(input(), 0, FILL_KINDS_ALL);
    expect(skyOf(fill)).toBe('golden-hour');
    for (const k of SKY_PRESETS) {
      const f = withSky(fill, k);
      expect(skyOf(f)).toBe(k);
      expect(f.styles.filter((x) => x.kind === 'sky')).toEqual([{ kind: 'sky', rule: SKY_RULE[k], seed: 0, guide: 'none', preset: k }]);
      expect({ ...f, styles: [] }).toEqual({ ...fill, styles: [] });
      expect(f.styles.filter((x) => x.kind !== 'sky')).toEqual(fill.styles.filter((x) => x.kind !== 'sky'));
    }
    expect(withSky(fill, 'golden-hour')).toEqual(fill);
    expect(skyOf(fill)).toBe('golden-hour');   // the fill itself is not changed
  });
  it('the list and the provenance name the chosen preset\'s rule and method, one row', () => {
    const f = withSky(noRulesFill(input(), 0, FILL_KINDS_ALL), 'night');
    const rows = inventedList(f).filter((r) => r.kind === 'sky');
    expect(rows).toMatchObject([{ rule: 'sky-night/v1', count: 1, method: RULE_METHOD['sky-night/v1'] }]);
    const prov = provenanceJson({ output: 'x.png', kind: 'image', rows: inventedList(f), box: BOX, at: '2026-12-05T10:00:00.000Z', sources: ['OpenStreetMap contributors (ODbL)'] });
    expect(prov).toContain('sky-night/v1'); expect(prov).not.toContain('sky-preset/v1');
  });
  it('a fill with no sky record keeps none', () => {
    const f = noRulesFill(input(), 0);   // the four kinds of part 1
    expect(skyOf(f)).toBeNull(); expect(withSky(f, 'dawn')).toEqual(f);
  });
});
