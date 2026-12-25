// A new module list on the kept map: the layers of the modules that go hidden, those of the ones that come added once
// and only shown again later; nothing removed unless its type or source changed.
import { describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { places, themeAsShown, themeIds } from '../core/config';
import type { OdModule } from '../core/module';
import type { Theme } from '../core/types';
import { addModuleLayers, moduleLayerHidden, reconcileModules, restyleModules } from './style-layers';
import { showExtrusions } from './use-reveal';
import { setDeclutter } from './clip-declutter';

/** A style as a list: the basemap's own layers (a road, a label), ours added before an id, moved, hidden. */
function fakeMap() {
  const layers: { id: string; type: string; layout: Record<string, unknown>; paint: Record<string, unknown>; filter?: unknown }[] = [
    { id: 'road', type: 'line', layout: {}, paint: {}, ...{ 'source-layer': 'transportation' } },
    { id: 'label', type: 'symbol', layout: {}, paint: {} },
  ];
  const calls: string[] = [];
  const idx = (id: string) => layers.findIndex((l) => l.id === id);
  const insert = (l: (typeof layers)[number], before?: string) => { const i = before ? idx(before) : -1; if (i < 0) layers.push(l); else layers.splice(i, 0, l); };
  const m = {
    getStyle: () => ({ layers }),
    getLayer: (id: string) => layers.find((l) => l.id === id),
    getSource: () => ({}),
    addLayer: (spec: { id: string; type: string; layout?: Record<string, unknown>; paint?: Record<string, unknown> }, before?: string) => { calls.push(`add ${spec.id}`); insert({ ...spec, layout: { ...(spec.layout ?? {}) }, paint: { ...(spec.paint ?? {}) } }, before); },
    removeLayer: (id: string) => { calls.push(`remove ${id}`); layers.splice(idx(id), 1); },
    moveLayer: (id: string, before?: string) => { calls.push(`move ${id}`); const [l] = layers.splice(idx(id), 1); insert(l, before); },
    getLayoutProperty: (id: string, k: string) => layers[idx(id)]?.layout[k],
    setLayoutProperty: (id: string, k: string, v: unknown) => { if (id.startsWith('od:')) calls.push(`layout ${id} ${k}=${v}`); layers[idx(id)].layout[k] = v; },
    setPaintProperty: (id: string, k: string, v: unknown) => { calls.push(`paint ${id} ${k}=${v}`); layers[idx(id)].paint[k] = v; },
    setFilter: (id: string, f: unknown) => { calls.push(`filter ${id}`); layers[idx(id)].filter = f; },
    setLayerZoomRange: (id: string) => { calls.push(`zoom ${id}`); },
  };
  return { m: m as unknown as MLMap, calls, layers, ids: () => layers.map((l) => l.id) };
}

const place = places['cluj-napoca'];
const theme = themeAsShown(themeIds[0]);
const tint = (t: Theme) => String((t.fx as { tint?: string } | undefined)?.tint ?? 'gray');
const mod = (id: string, n = 1, type = 'fill'): OdModule => ({ id, requires: [], layers: (t: Theme) => Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}`, type, paint: { 'fill-color': tint(t) } })) } as unknown as OdModule);
const A = mod('a', 2), B = mod('b'), C = mod('c');

describe('reconcileModules', () => {
  it('false on a map whose module layers addModules never drew (the caller adds them all)', () => {
    const { m, calls } = fakeMap();
    expect(reconcileModules(m, place, theme, [A])).toBe(false);
    expect(calls).toEqual([]);
  });
  it('a module that goes: its layers hidden, nothing removed or added', () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [A, B]);
    f.calls.length = 0;
    expect(reconcileModules(f.m, place, theme, [A])).toBe(true);
    expect(f.calls).toEqual(['layout od:b-0 visibility=none']);
  });
  it('a module that comes back: shown again with its values set, not added', () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [A, B]);
    reconcileModules(f.m, place, theme, [A]);
    f.calls.length = 0;
    reconcileModules(f.m, place, theme, [A, B]);
    expect(f.calls.filter((c) => c.startsWith('add') || c.startsWith('remove'))).toEqual([]);
    expect(f.calls).toContain('layout od:b-0 visibility=visible');
  });
  it('a module never drawn: added once, in the modules order, under the labels', () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [A, C]);
    f.calls.length = 0;
    reconcileModules(f.m, place, theme, [A, B, C]);
    expect(f.calls.filter((c) => c.startsWith('add') || c.startsWith('remove'))).toEqual(['add od:b-0']);
    expect(f.ids()).toEqual(['road', 'od:a-0', 'od:a-1', 'od:b-0', 'od:c-0', 'label']);
  });
  it('the kept layers of a new look take only the values that differ', () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [A]);
    f.calls.length = 0;
    const red = { ...theme, fx: { ...(theme.fx ?? {}), tint: 'red' } } as Theme;
    reconcileModules(f.m, place, red, [A]);
    expect(f.calls).toEqual(['paint od:a-0 fill-color=red', 'paint od:a-1 fill-color=red']);
  });
  it('a layer whose type changed: that layer alone added again', () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [mod('d', 1, 'fill')]);
    f.calls.length = 0;
    reconcileModules(f.m, place, theme, [mod('d', 1, 'line')]);
    expect(f.calls.filter((c) => c.startsWith('add') || c.startsWith('remove'))).toEqual(['remove od:d-0', 'add od:d-0']);
  });
  it('a value restyled in place is the one a module shown again starts from (no stale value)', () => {
    const f = fakeMap();
    const red = { ...theme, fx: { ...(theme.fx ?? {}), tint: 'red' } } as Theme;
    addModuleLayers(f.m, place, theme, [A, B]);
    restyleModules(f.m, place, theme, red, [A, B]);
    reconcileModules(f.m, place, red, [A]);
    reconcileModules(f.m, place, theme, [A, B]);
    expect(f.layers.find((l) => l.id === 'od:b-0')!.paint['fill-color']).toBe('gray');
    expect(f.layers.find((l) => l.id === 'od:a-0')!.paint['fill-color']).toBe('gray');
  });
});

// The code that hides a layer for a while and shows it back after (the reveal's end, the clip's declutter) does not
// show again a layer of a module that left meanwhile.
describe('a layer the module plan holds hidden stays hidden', () => {
  const X = mod('x', 1, 'fill-extrusion'), Y = mod('y', 1, 'fill-extrusion');
  const vis = (f: ReturnType<typeof fakeMap>, id: string) => f.layers.find((l) => l.id === id)!.layout.visibility;
  const extrusions = (f: ReturnType<typeof fakeMap>) => f.layers.filter((l) => l.type === 'fill-extrusion' && l.id.startsWith('od:')).map((l) => l.id);
  it('the reveal on then off: the extrusions of a module that left stay hidden, the others come back', () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [X, Y]);
    for (const id of extrusions(f)) f.m.setLayoutProperty(id, 'visibility', 'none'); // the reveal on
    reconcileModules(f.m, place, theme, [Y]);
    expect(moduleLayerHidden(f.m, 'od:x-0')).toBe(true);
    showExtrusions(f.m, extrusions(f)); // the reveal off
    expect(vis(f, 'od:x-0')).toBe('none');
    expect(vis(f, 'od:y-0')).toBe('visible');
  });
  it('without a reconcile (?rebuild=legacy) the reveal\'s end shows every extrusion, as before', () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [X, Y]);
    for (const id of extrusions(f)) f.m.setLayoutProperty(id, 'visibility', 'none');
    showExtrusions(f.m, extrusions(f));
    expect([vis(f, 'od:x-0'), vis(f, 'od:y-0')]).toEqual(['visible', 'visible']);
  });
  const P = { id: 'p', requires: [], layers: () => [{ id: 'p-0', type: 'symbol', 'source-layer': 'poi', layout: {}, paint: {} }] } as unknown as OdModule;
  it('the declutter on then off: a POI layer of a module that left during the clip stays hidden', async () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [P, Y]);
    await setDeclutter(f.m, true);
    expect(vis(f, 'od:p-0')).toBe('none');
    reconcileModules(f.m, place, theme, [Y]);
    await setDeclutter(f.m, false);
    expect(vis(f, 'od:p-0')).toBe('none');
  });
  it('the declutter: a POI layer hidden by the plan at the clip\'s start and shown during it is visible after', async () => {
    const f = fakeMap();
    addModuleLayers(f.m, place, theme, [P, Y]);
    reconcileModules(f.m, place, theme, [Y]);
    await setDeclutter(f.m, true);
    reconcileModules(f.m, place, theme, [P, Y]); // the plan shows it: the declutter on again hides it (MapView, modules)
    expect(vis(f, 'od:p-0')).toBe('visible');
    await setDeclutter(f.m, true);
    expect(vis(f, 'od:p-0')).toBe('none');
    await setDeclutter(f.m, false);
    expect(vis(f, 'od:p-0')).toBe('visible');
  });
});
