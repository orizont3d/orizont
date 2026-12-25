// @vitest-environment happy-dom
// The free "Your data" panel. A file is read in the browser (the public core's reader; no Worker in tests, so the
// direct call), its layer is listed with its features as a list, a refusal is a sentence in role="alert", and the
// panel and the dialog have no axe violations in both languages. Nothing is fetched: fetch must not be called.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRestore, YourFileHost, YourFilePanel } from './YourFile';
import { memoryStore, setKeepStore } from './keep';
import { clearLayers, getLayers } from './registry';
import { closeFilePanel, openFilePanel } from './file-panel-state';
import type { MapLike } from './map-layer';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => { setKeepStore(memoryStore()); resetRestore(); });
afterEach(() => { clearLayers(); closeFilePanel(); vi.restoreAllMocks(); document.body.innerHTML = ''; setKeepStore(null); });

const geo = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [23.59, 46.77] }, properties: { name: 'Garden', kind: 'park' } }, { type: 'Feature', geometry: { type: 'Point', coordinates: [23.6, 46.78] }, properties: { name: 'Well', kind: 'water' } }] });
const s70 = JSON.stringify({ type: 'FeatureCollection', crs: { type: 'name', properties: { name: 'EPSG:3844' } }, features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [392000, 586000] }, properties: {} }] });
const fakeMap = () => {
  const layers = new Set<string>(); const sources = new Set<string>(); const fits: unknown[] = [];
  const m: MapLike & { on: () => void; off: () => void } = {
    addSource: (id) => { sources.add(id); }, addLayer: (l) => { layers.add((l as { id: string }).id); }, removeLayer: (id) => { layers.delete(id); }, removeSource: (id) => { sources.delete(id); },
    getLayer: (id) => layers.has(id) || undefined, getSource: (id) => sources.has(id) || undefined, setPaintProperty: () => {}, setLayoutProperty: () => {}, fitBounds: (b) => { fits.push(b); }, on: () => {}, off: () => {},
  };
  return { m, layers, sources, fits };
};
const mount = async (node: ReturnType<typeof createElement>) => { const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el); await act(async () => { root.render(node); }); return { el, root }; };
const choose = async (el: HTMLElement, name: string, text: string) => {
  const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
  const file = new File([text], name);
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  for (let i = 0; i < 20 && !/features on the map|not opened|obiecte pe hartă|nu a fost deschis/.test(el.textContent ?? ''); i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
};

describe('Your data (free)', () => {
  it('says the limits and that the file stays on the device, before a file is chosen; no axe violations (en, ro)', async () => {
    for (const lang of ['en', 'ro'] as const) {
      const { el, root } = await mount(createElement(YourFilePanel, { lang, map: null }));
      expect(el.textContent).toMatch(lang === 'en' ? /Files you open stay in your browser/ : /rămân în browserul tău/);
      expect(el.textContent).toMatch(lang === 'en' ? /GeoJSON, CSV with latitude and longitude columns, or GPX/ : /GeoJSON, CSV cu coloane de latitudine și longitudine, sau GPX/);
      expect(el.textContent).not.toMatch(/KML/);
      expect(el.textContent).toMatch(/50 MB/);
      expect(el.textContent).toMatch(lang === 'en' ? /250,000 features/ : /250\.000 de obiecte/);
      expect(el.querySelector('label[for]')?.textContent).toMatch(/Choose a file|Alege un fișier/);
      expect((await axe.run(el)).violations.map((v) => v.id)).toEqual([]);
      await act(async () => { root.unmount(); }); el.remove();
    }
  });
  it('opens a GeoJSON in the browser: a layer on the map, listed, with its features as a list; nothing is fetched', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const map = fakeMap();
    const { el } = await mount(createElement(YourFilePanel, { lang: 'en', map: map.m }));
    await choose(el, 'places.geojson', geo);
    expect(el.querySelector('[role="status"]')?.textContent).toBe('places: 2 features on the map.');
    expect(getLayers()).toHaveLength(1);
    expect(map.fits).toHaveLength(1);
    expect(el.querySelectorAll('.ud-layer')).toHaveLength(1);
    expect(el.querySelector('.ud-table summary')?.textContent).toBe('The features as a list');
    expect(el.querySelector('.ud-table table')?.textContent).toContain('Garden');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect((await axe.run(el)).violations.map((v) => v.id)).toEqual([]);
  });
  it('a projected file is refused with a visible sentence, nothing added', async () => {
    const { el } = await mount(createElement(YourFilePanel, { lang: 'en', map: null }));
    await choose(el, 'cadastre.geojson', s70);
    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toMatch(/The file is in EPSG:3844, not in longitude \/ latitude\. Converting between coordinate systems is not available here/);
    expect(el.querySelector('input[type="file"]')?.getAttribute('aria-describedby')).toContain(alert!.id);
    expect(getLayers()).toHaveLength(0);
    expect((await axe.run(el)).violations.map((v) => v.id)).toEqual([]);
  });
  it('the host keeps the layers on the map with the dialog closed; the dialog opens from the store, focus on Close, Escape closes', async () => {
    const map = fakeMap();
    const { el } = await mount(createElement(YourFileHost, { lang: 'en', map: map.m }));
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => { openFilePanel(); });
    const dlg = el.querySelector('[role="dialog"]')!;
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close');
    await choose(el, 'places.geojson', geo);
    expect(map.sources.size).toBe(1);
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(map.sources.size).toBe(1);
  });
});
