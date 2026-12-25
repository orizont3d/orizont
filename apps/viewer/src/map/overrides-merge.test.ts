import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyOverrides, forgetOverrides } from './streets';
import { scaleRules } from '../core/generalize';
import type { Theme } from '../core/types';

type Layer = { id: string; layout: Record<string, unknown>; paint: Record<string, unknown>; filter?: unknown; minzoom?: number; maxzoom?: number };
const IDS = ['background', 'landcover_wood', 'park', 'building', 'highway-name-path', 'highway-name-minor', 'highway-name-major', 'highway-shield', 'road_shield', 'poi_r1', 'place_suburb', 'place_city', 'water_name'];

function fakeMap() {
  const layers: Layer[] = IDS.map((id) => ({ id, layout: { visibility: 'visible' }, paint: {} }));
  const get = (id: string) => layers.find((l) => l.id === id)!;
  return {
    layers,
    getStyle: () => ({ layers: layers.map((l) => ({ id: l.id, minzoom: l.minzoom, maxzoom: l.maxzoom })) }),
    getLayer: (id: string) => get(id),
    setPaintProperty: (id: string, p: string, v: unknown) => { get(id).paint[p] = v; },
    setLayoutProperty: (id: string, p: string, v: unknown) => { if (v === undefined) delete get(id).layout[p]; else get(id).layout[p] = v; },
    getLayoutProperty: (id: string, p: string) => get(id).layout[p],
    setFilter: (id: string, f: unknown) => { get(id).filter = f ?? undefined; },
    getFilter: (id: string) => get(id).filter,
    setLayerZoomRange: (id: string, a: number, b: number) => { get(id).minzoom = a; get(id).maxzoom = b; },
  };
}

function day18Overrides(m: ReturnType<typeof fakeMap>, theme: Theme) {
  for (const rule of scaleRules(m.getStyle().layers as never, theme)) {
    for (const layer of m.getStyle().layers) if (new RegExp(rule.match).test(layer.id)) {
      for (const [prop, value] of Object.entries(rule.paint)) m.setPaintProperty(layer.id, prop, value);
      m.setLayerZoomRange(layer.id, rule.minzoom, layer.maxzoom ?? 24);
    }
  }
  for (const rule of theme.basemap.overrides ?? []) {
    const re = new RegExp(rule.match);
    for (const layer of m.getStyle().layers) {
      if (!re.test(layer.id)) continue;
      for (const [prop, value] of Object.entries(rule.paint ?? {})) m.setPaintProperty(layer.id, prop, value);
      for (const [prop, value] of Object.entries((rule as { layout?: Record<string, unknown> }).layout ?? {})) m.setLayoutProperty(layer.id, prop, value);
    }
  }
}

const theme = (id: string) => JSON.parse(readFileSync(new URL(`../../../../themes/${id}/theme.json`, import.meta.url), 'utf8')) as Theme;
const state = (m: ReturnType<typeof fakeMap>) => JSON.stringify(m.layers);

describe('theme overrides: the kept function and story 18', () => {
  it('The same layers, paints and layout as story 18 own version, once and on every step', () => {
    const a = fakeMap(), b = fakeMap(), t = theme('null-zi');
    for (let step = 0; step < 3; step++) { applyOverrides(a as never, t); day18Overrides(b, t); expect(state(a)).toBe(state(b)); }
    expect(a.layers.find((l) => l.id === 'highway-shield')!.layout.visibility).toBe('none');
  });
  it('a theme that follows puts the style values back', () => {
    const m = fakeMap();
    applyOverrides(m as never, theme('null-zi'));
    applyOverrides(m as never, { basemap: { overrides: [] } } as unknown as Theme);
    expect(m.layers.find((l) => l.id === 'highway-shield')!.layout.visibility).toBe('visible');
    forgetOverrides(m as never);
  });
  it('a rule without paint is accepted', () => {
    const m = fakeMap();
    applyOverrides(m as never, { basemap: { overrides: [{ match: '^poi', layout: { visibility: 'none' } }] } } as unknown as Theme);
    expect(m.layers.find((l) => l.id === 'poi_r1')!.layout.visibility).toBe('none');
  });
});
