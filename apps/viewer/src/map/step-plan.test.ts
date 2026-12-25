// A step's own fx is a state of the kept layers; the frame-only keys are nothing to the map.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { themeAsShown, themeIds } from '../core/config';
import type { Theme } from '../core/types';
import { FRAME_FX, mapKeys, odShapeOf, planStep, STATE_FX } from './step-plan';

const base = themeAsShown(themeIds[0]);
const withFx = (fx: Record<string, unknown>): Theme => ({ ...base, fx: { ...(base.fx ?? {}), ...fx } });
const mod = (ids: (t: Theme) => string[]) => ({ id: 'm', layers: (t: Theme) => ids(t).map((id) => ({ id, type: 'fill', source: 's', paint: { 'fill-color': String((t.fx as { c?: string } | undefined)?.c) } })) });
const keys = (t: Theme, mods = [mod(() => ['a'])], mode: 'state' | 'legacy' = 'state') => mapKeys(t, 'm:', 'p', t, mode, mode === 'state' ? odShapeOf(mods, t) : '');

describe('the plan of a step fx', () => {
  it('a frame-only key (the clip frame note, the quiet clip map, the clock) changes nothing on the map', () => {
    for (const k of ['frameNote', 'clipMap', 'timecode', 'chartOnly'])
      expect(planStep(keys(base), keys(withFx({ [k]: { en: 'x' } })), 'state')).toEqual([]);
  });
  it('a step fx that keeps the od layers: in place (fx), no rebuild', () => {
    expect(planStep(keys(withFx({ c: 'red' })), keys(withFx({ c: 'blue' })), 'state')).toEqual(['fx']);
  });
  it('a step fx that draws other od layers: still in place (only those layers added once or hidden, reconcileModules)', () => {
    const two = mod((t) => ((t.fx as { c?: string }).c === 'red' ? ['a'] : ['a', 'b']));
    expect(planStep(keys(withFx({ c: 'red' }), [two]), keys(withFx({ c: 'blue' }), [two]), 'state')).toEqual(['fx']);
  });
  it('legacy: the same step fx rebuilds the look', () => {
    expect(planStep(keys(withFx({ c: 'red' }), undefined, 'legacy'), keys(withFx({ c: 'blue' }), undefined, 'legacy'), 'legacy')).toEqual(['look']);
  });
  it('a new module list on the same place: mods (no rebuild); a new place: a rebuild', () => {
    const a = keys(base), b = { ...keys(base), modules: 'm:,n:' }, c = { ...keys(base), place: 'q' };
    expect(planStep(a, b, 'state')).toEqual(['mods']);
    expect(planStep(a, c, 'state')).toEqual(['modules']);
  });
  it('a new theme rebuilds once', () => {
    const other = themeAsShown(themeIds.find((id) => id !== base.id)!);
    expect(planStep(keys(base), keys(other), 'state')).toEqual(['look']);
  });
});

// The gate: a frame-only key read by the map's layers would be missed between steps. None of map/, three/, modules/
// reads them; `clipMap` only in MapView's own effect for the clip's quiet map (it has its own dependency).
// three/gl-contexts.ts is the list of the page's WebGL contexts: it names an fx key as a label, it reads nothing.
describe('the frame-only keys are not read by the map', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f) && !/\.test\./.test(f) && !p.endsWith('step-plan.ts')) files.push(p); } };
  for (const d of ['src/map', 'src/three', '../../modules']) walk(join(root, d));
  const text = files.map((f) => [f, readFileSync(f, 'utf8')] as const);
  it.each(FRAME_FX.filter((k) => !STATE_FX.includes(k)))('%s', (k) => {
    const re = new RegExp(`\\b${k}\\b`);
    const hits = text.filter(([f, t]) => re.test(t) && !(k === 'clipMap' && f.endsWith('map/MapView.tsx')) && !f.endsWith('three/gl-contexts.ts')).map(([f]) => f.slice(root.length));
    expect(hits).toEqual([]);
  });
});
