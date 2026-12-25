// The Style picker's map (core/style-levels.json): every theme it names is in the public build (the same generated
// list the public build reads, scripts/public-allow.mjs requiredContent), never a held or private theme; at most three
// variants per level, each named in EN and RO; Realistic on and removable by its `on`; the low GPU tier keeps only the
// light variants.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { publicInputs, requiredContent } from '../../scripts/public-allow.mjs';
import { HELD_THEMES } from '../../scripts/public-catalog';
import { ALL_LEVELS, MAX_VARIANTS, levelLimited, levelOn, offeredLevels, styleOf, variantFor, variantOn, type StyleLevel } from './style-levels';

const ROOT = join(import.meta.dirname, '../../../..');
const ids = ALL_LEVELS.flatMap((l) => l.variants.map((v) => v.theme));

describe('the Style picker names only public themes', () => {
  it('every theme is in the public build (the generated list)', async () => {
    const req = requiredContent(ROOT, await publicInputs(ROOT)) as { themes: Map<string, Set<string>> };
    const pub = [...req.themes.keys()];
    expect(pub.length).toBeGreaterThan(20);
    for (const id of ids) expect(pub, id).toContain(id);
  });
  it('every theme lives in themes/ (public), none is held', () => {
    for (const id of ids) {
      expect(existsSync(join(ROOT, 'themes', id, 'theme.json')), id).toBe(true);
      expect(HELD_THEMES, id).not.toContain(id);
    }
  });
  it('and in the last public build, when there is one (dist-public.modules.json)', () => {
    const file = join(import.meta.dirname, '../../dist-public.modules.json');
    if (!existsSync(file)) return;
    const mods = Object.keys((JSON.parse(readFileSync(file, 'utf8')) as { modules: Record<string, unknown> }).modules);
    for (const id of ids) expect(mods, id).toContain(`themes/${id}/theme.json`);
  });
});

describe('the levels', () => {
  it('Simple, Medium, Realistic, in this order, all on', () => {
    expect(ALL_LEVELS.map((l) => [l.id, l.on])).toEqual([['simple', true], ['medium', true], ['realistic', true]]);
  });
  it('at most three variants each, unique ids, names and hints in EN and RO', () => {
    for (const l of ALL_LEVELS) {
      expect(l.variants.length, l.id).toBeLessThanOrEqual(MAX_VARIANTS);
      expect(new Set(l.variants.map((v) => v.id)).size).toBe(l.variants.length);
      for (const s of [l.name, l.hint, ...l.variants.map((v) => v.name)]) { expect(s.en.trim()).not.toBe(''); expect(s.ro.trim()).not.toBe(''); }
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('Realistic has a light variant for a low GPU tier', () => {
    expect(ALL_LEVELS.find((l) => l.id === 'realistic')!.variants.filter((v) => v.light).map((v) => v.theme)).toEqual(['realism-simplified']);
  });
  it('Realistic `on: false` leaves Simple and Medium', () => {
    const off: StyleLevel[] = ALL_LEVELS.map((l) => (l.id === 'realistic' ? { ...l, on: false } : l));
    expect(offeredLevels(off, ids).map((l) => l.id)).toEqual(['simple', 'medium']);
    expect(styleOf(offeredLevels(off, ids), 'realism-max')).toBeNull();
  });
  it('a theme this build does not carry is not offered; an empty level goes', () => {
    const got = offeredLevels(ALL_LEVELS, ['civic', 'noapte', 'macheta']);
    expect(got.map((l) => [l.id, l.variants.map((v) => v.theme)])).toEqual([['simple', ['civic', 'noapte']], ['medium', ['macheta']]]);
  });
});

describe('the GPU tier', () => {
  const real = ALL_LEVELS.find((l) => l.id === 'realistic')!;
  it('low: Realistic keeps only Light and says so; the others are whole', () => {
    expect(real.variants.filter((v) => variantOn(real, v, 'low')).map((v) => v.id)).toEqual(['light']);
    expect(levelOn(real, 'low')).toBe(true);
    expect(levelLimited(real, 'low')).toBe(true);
    for (const l of ALL_LEVELS.filter((x) => x.id !== 'realistic')) expect(levelLimited(l, 'low'), l.id).toBe(false);
    expect(variantFor(real, 'night', 'low')!.theme).toBe('realism-simplified');
  });
  it('mid, high or unknown: everything on; the light (Night) is kept across levels', () => {
    for (const tier of ['mid', 'high', null] as const) expect(real.variants.every((v) => variantOn(real, v, tier))).toBe(true);
    expect(variantFor(real, 'night', 'high')!.theme).toBe('realism-max-noapte');
  });
  it('Realistic is the one heavy level', () => {
    expect(ALL_LEVELS.filter((l) => l.heavy).map((l) => l.id)).toEqual(['realistic']);
  });
  it('low, a level with no light variant is off', () => {
    expect(levelOn({ ...real, variants: real.variants.filter((v) => !v.light) }, 'low')).toBe(false);
  });
});
