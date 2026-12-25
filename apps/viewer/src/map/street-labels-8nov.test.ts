// The road ref shields spread at street level; the night light map's untagged lamps not orange.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { streetLabelSpacing } from './streets';
import { LIGHT_MAP, poolFallback } from '../fx/light-map';

const shield = { 'icon-image': ['concat', 'road_', ['get', 'ref_length']], 'symbol-placement': ['step', ['zoom'], 'point', 11, 'line'], 'symbol-spacing': 200, 'text-field': ['to-string', ['get', 'ref']] };
const name = { 'symbol-placement': 'line', 'symbol-spacing': 350, 'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']] };

describe('street labels at street level', () => {
  it('reaches the shields placed with a zoom step (Positron highway-shield-non-us)', () => {
    const l = streetLabelSpacing(shield, 3)!;
    expect(l).not.toBeNull();
    expect(l['icon-padding']).toBeDefined();
    expect(l['text-padding']).toEqual(['interpolate', ['linear'], ['zoom'], 15, 2, 17, 60, 19, 140]);
    const sp = l['symbol-spacing'] as unknown[];
    expect(sp[sp.length - 1]).toBe(1800);
  });
  it('spreads a ref-only line label (dark motorway refs) and keeps names as before', () => {
    expect(streetLabelSpacing({ 'symbol-placement': 'line', 'text-field': ['to-string', ['get', 'ref']] }, 3)!['text-padding']).toBeDefined();
    expect(streetLabelSpacing(name, 3)).toEqual({ 'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 16, 350, 19, 1050] });
  });
  it('leaves point labels alone', () => {
    expect(streetLabelSpacing({ 'text-field': ['get', 'ref'] }, 3)).toBeNull();
    expect(streetLabelSpacing(undefined, 3)).toBeNull();
  });
});

describe('the light map of the night theme', () => {
  it('falls back to the theme light unless its own colour is set', () => {
    expect(LIGHT_MAP.color).toBe('');
    expect(poolFallback(LIGHT_MAP, '#ff952f')).toBe('#ff952f');
    expect(poolFallback({ color: '#ffd9a0' }, '#ff952f')).toBe('#ffd9a0');
  });
  it('oras-noaptea gives its untagged lamps a lamp light, not the saturated orange of ui.sun', () => {
    const t = JSON.parse(readFileSync(new URL('../../../../themes/oras-noaptea/theme.json', import.meta.url), 'utf8'));
    expect(t.fx.lightMap.color).toBe('#ffd9a0');
  });
});
