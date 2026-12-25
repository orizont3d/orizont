// @vitest-environment happy-dom
// The layers of a point with no place of its own: every layer listed, its state a word, a missing layer with its
// reason (NoData), the credits exact; accessible (axe).
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { GLOBAL_REGISTRY, type Registry } from '../core/layer-cascade/resolve';
import { planetCredits, planetRows, resolvePlanet } from '../core/layer-cascade/planet';
import { PlanetCredits, PlanetLayers } from './PlanetLayers';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const served = (): Registry => { const r = structuredClone(GLOBAL_REGISTRY); for (const v of Object.values(r.layers)) for (const e of v.planet ?? []) { e.served = true; delete e.verify; } return r; };

async function render(registry: Registry, lang: 'en' | 'ro') {
  const el = document.createElement('div'); document.body.append(el);
  const root = createRoot(el);
  const all = resolvePlanet({ registry });
  await act(async () => { root.render(createElement('div', null, createElement(PlanetLayers, { rows: planetRows(all, lang, registry), lang }), createElement(PlanetCredits, { credits: planetCredits(all, lang), lang }))); });
  return { el, done: () => { act(() => root.unmount()); el.remove(); } };
}

describe('the layer list of a bare point', () => {
  it('with no raster set on the host: every layer is listed; the sets not on the host are missing with the reason, never a silent gap', async () => {
    const before = structuredClone(GLOBAL_REGISTRY) as Registry;
    for (const k of ['landcover', 'growth']) for (const e of before.layers[k].planet ?? []) e.served = false;
    const r = await render(before, 'en');
    const rows = [...r.el.querySelectorAll('.planet-layers > li')];
    expect(rows).toHaveLength(Object.keys(GLOBAL_REGISTRY.layers).length);
    const land = rows.find((li) => li.textContent!.startsWith('Land cover'))!;
    expect(land.getAttribute('data-state')).toBe('missing');
    expect(land.textContent).toContain('MISSING');
    expect(land.textContent).toContain('No data here');
    expect(land.textContent).toContain('the planet-wide layer is not served yet');
    expect(land.textContent).toContain('Source looked for: ESA WorldCover 10 m (CC BY 4.0).');
    const b = rows.find((li) => li.textContent!.startsWith('Buildings'))!;
    expect(b.getAttribute('data-state')).toBe('shown');
    expect(b.textContent).toContain('Not served yet: Overture Maps buildings');
    expect(r.el.querySelector('.planet-credits')!.textContent).toContain('OpenFreeMap (c) OpenMapTiles Data from OpenStreetMap');
    const res = await axe.run(r.el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
    r.done();
  });
  it('once served: "shown at reduced resolution" as a word, both resolutions, the height order, the exact citation', async () => {
    const r = await render(served(), 'ro');
    const rows = [...r.el.querySelectorAll('.planet-layers > li')];
    const land = rows.find((li) => li.textContent!.startsWith('Acoperirea terenului'))!;
    expect(land.getAttribute('data-state')).toBe('reduced');
    expect(land.textContent).toContain('GLOBAL, AFIȘAT LA REZOLUȚIE REDUSĂ');
    expect(land.textContent).toContain('sursa 10 m, afișat la aproximativ 150 m la ecuator');
    expect(rows.find((li) => li.textContent!.startsWith('Clădiri'))!.textContent).toContain('înălțime necunoscută: desenată la 9 m');
    expect(rows.find((li) => li.textContent!.startsWith('Coronament'))!.getAttribute('data-state')).toBe('missing');
    expect(r.el.querySelector('.planet-credits')!.textContent).toContain(GLOBAL_REGISTRY.layers.landcover.global!.citation!);
    const res = await axe.run(r.el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
    r.done();
  });
});

describe('the credits of the Overture buildings layer', () => {
  it('lists the 8 source lines of the licence file under the layer\'s credit, readable as a list', async () => {
    const reg = served();
    const r = await render(reg, 'en');
    const lists = [...r.el.querySelectorAll('.planet-credit-sources')];
    expect(lists).toHaveLength(1);
    expect(lists[0].querySelectorAll('li')).toHaveLength(8);
    expect(lists[0].textContent).toContain('Esri Community Maps contributors. Available under CC BY 4.0.');
    const res = await axe.run(r.el);
    expect(res.violations).toEqual([]);
    r.done();
  });
});

