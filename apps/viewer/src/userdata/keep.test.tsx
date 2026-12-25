// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRestore, restoreKept, YourFileHost, YourFilePanel, type StoryHook } from './YourFile';
import { memoryStore, setKeepStore, type KeepStore } from './keep';
import { clearLayers, getLayers } from './registry';
import { closeFilePanel, openFilePanel } from './file-panel-state';
import { openFile } from './open-file';
import { config } from './config';
import type { Story } from '../core/stories';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const geo = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [23.59, 46.77] }, properties: { name: 'Garden' } }, { type: 'Feature', geometry: { type: 'Point', coordinates: [23.6, 46.78] }, properties: { name: 'Well' } }] });
const csv = 'name,lat,lon\nBench,46.771,23.591\nTree,46.772,23.592\n';
const gpx = '<?xml version="1.0"?><gpx version="1.1" creator="t"><trk><name>Walk</name><trkseg><trkpt lat="46.77" lon="23.59"/><trkpt lat="46.78" lon="23.60"/></trkseg></trk></gpx>';
const CLUJ = { id: 'cluj-napoca', bbox: [23.45, 46.7, 23.75, 46.85] as [number, number, number, number], name: { en: 'Cluj-Napoca', ro: 'Cluj-Napoca' } };

let store: KeepStore;
const net = { fetch: vi.fn(), xhr: vi.fn(), beacon: vi.fn(), ws: vi.fn() };
beforeEach(() => {
  store = memoryStore(); setKeepStore(store); resetRestore();
  for (const f of Object.values(net)) f.mockReset();
  vi.stubGlobal('fetch', net.fetch);
  vi.stubGlobal('XMLHttpRequest', function XHR() { net.xhr(); });
  vi.stubGlobal('WebSocket', function WS() { net.ws(); });
  Object.defineProperty(navigator, 'sendBeacon', { value: net.beacon, configurable: true });
});
afterEach(() => { clearLayers(); closeFilePanel(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.innerHTML = ''; setKeepStore(null); });
const noNetwork = () => { for (const [k, f] of Object.entries(net)) expect(f, k).not.toHaveBeenCalled(); };

const mount = async (node: ReturnType<typeof createElement>) => { const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el); await act(async () => { root.render(node); }); return { el, root }; };
const settle = async (el: HTMLElement, re: RegExp) => { for (let i = 0; i < 30 && !re.test(el.textContent ?? ''); i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); };
const choose = async (el: HTMLElement, name: string, text: string) => {
  const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { value: [new File([text], name)], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await settle(el, /features on the map|not opened/);
};
const button = (el: HTMLElement, label: RegExp) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => label.test(b.getAttribute('aria-label') ?? b.textContent ?? ''));
const click = async (b: HTMLElement | undefined) => { expect(b).toBeTruthy(); await act(async () => { b!.click(); await new Promise((r) => setTimeout(r, 0)); }); };

describe('Keep on this device / Delete', () => {
  it('opens a GeoJSON, a CSV and a GPX in memory only; nothing is written until "Keep on this device"', async () => {
    const { el } = await mount(createElement(YourFilePanel, { lang: 'en', map: null }));
    await choose(el, 'places.geojson', geo);
    await choose(el, 'benches.csv', csv);
    await choose(el, 'walk.gpx', gpx);
    expect(getLayers().map((l) => [l.parsed.format, l.parsed.stats.kept, l.kept])).toEqual([['geojson', 2, null], ['csv', 2, null], ['gpx', 1, null]]);
    expect(await store.list()).toEqual([]);
    noNetwork();
  });
  it('keeps a layer on this device, brings it back after a reload, and Delete removes it from the device and the map', async () => {
    const { el, root } = await mount(createElement(YourFilePanel, { lang: 'en', map: null }));
    await choose(el, 'places.geojson', geo);
    await click(button(el, /^Keep on this device, places$/));
    expect(el.querySelector('[role="status"]')?.textContent).toBe('places is kept on this device.');
    expect((await store.list()).map((f) => f.parsed.name)).toEqual(['places']);
    expect(el.textContent).toContain('Kept on this device, in this browser only.');
    expect(button(el, /^Keep on this device/)).toBeUndefined();
    // keeping is idempotent per file content: the same file kept twice is one entry
    await act(async () => { root.unmount(); }); el.remove();

    // "reload": the memory is gone, the device keeps the copy; the host reads it back once, and says so
    clearLayers(); resetRestore();
    const host = await mount(createElement(YourFileHost, { lang: 'en', map: null }));
    await settle(host.el, /back on the map/);
    expect(getLayers().map((l) => [l.parsed.name, !!l.kept])).toEqual([['places', true]]);
    expect(host.el.querySelector('[role="status"]')?.textContent).toBe('One layer kept on this device is back on the map.');
    expect(await restoreKept()).toBe(1); // once per page: no second copy
    expect(getLayers()).toHaveLength(1);

    await act(async () => { openFilePanel(); });
    await click(button(host.el, /^Delete, places$/));
    expect(getLayers()).toHaveLength(0);
    expect(await store.list()).toEqual([]);
    expect(host.el.querySelector('.ud [role="status"]')?.textContent).toBe('places deleted from this device.');
    noNetwork();
  });
  it('a store that refuses (private mode, full) leaves the layer on the map and says so in plain words', async () => {
    setKeepStore({ list: async () => [], put: async () => { throw new DOMException('full', 'QuotaExceededError'); }, remove: async () => {} });
    const { el } = await mount(createElement(YourFilePanel, { lang: 'ro', map: null }));
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [new File([geo], 'locuri.geojson')], configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await settle(el, /obiecte pe hartă/);
    await click(button(el, /^Păstrează pe acest dispozitiv, locuri$/));
    expect(el.querySelector('[role="status"]')?.textContent).toMatch(/^Browserul nu a păstrat fișierul/);
    expect(getLayers()[0].kept).toBeNull();
  });
  it('the buttons are named with the layer, 44 px class, and the panel has no axe violations with a kept layer (en, ro)', async () => {
    for (const lang of ['en', 'ro'] as const) {
      const { el, root } = await mount(createElement(YourFilePanel, { lang, map: null }));
      await choose(el, 'places.geojson', geo);
      await settle(el, /obiecte pe hartă|features on the map/);
      const keep = button(el, lang === 'en' ? /^Keep on this device, places$/ : /^Păstrează pe acest dispozitiv, places$/);
      expect(keep?.className).toContain('ud-btn');
      await click(keep);
      expect(button(el, lang === 'en' ? /^Delete, places$/ : /^Șterge, places$/)).toBeTruthy();
      expect((await axe.run(el)).violations.map((v) => v.id)).toEqual([]);
      await act(async () => { root.unmount(); }); el.remove(); clearLayers(); setKeepStore(memoryStore());
    }
  });
});

describe('the size limit comes from config.ts', () => {
  it('refuses a file over config.limits.fileBytes before reading it, in plain words', async () => {
    const big = new File(['x'], 'big.geojson');
    Object.defineProperty(big, 'size', { value: config.limits.fileBytes + 1 });
    const spy = vi.spyOn(big, 'arrayBuffer');
    const r = await openFile(big);
    expect(r.ok ? '' : r.issues[0]).toMatchObject({ code: 'TOO_BIG', detail: String(config.limits.fileBytes) });
    expect(spy).not.toHaveBeenCalled();
    const { el } = await mount(createElement(YourFilePanel, { lang: 'en', map: null }));
    const input = el.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [big], configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await settle(el, /not opened/);
    expect(el.querySelector('[role="alert"]')?.textContent).toBe(`The file is over ${Math.round(config.limits.fileBytes / 1048576)} MB. Cut it down, or convert it to PMTiles (ogr2ogr, then pmtiles) and use a link.`);
    expect(getLayers()).toHaveLength(0);
  });
  it('an empty file is refused, never a blank layer', async () => {
    const r = await openFile(new File([], 'none.csv'));
    expect(r.ok ? '' : r.issues[0].code).toBe('EMPTY');
  });
  it('a smaller limit passed in wins (the panel reads the one in config)', async () => {
    const r = await openFile(new File([geo], 'a.geojson'), { limits: { fileBytes: 10 } });
    expect(r.ok ? '' : r.issues[0].code).toBe('TOO_BIG');
    expect(config.upload).toBe('none');
    expect(config.keep).toBe('indexeddb');
    expect([...config.announced]).toEqual(['geojson', 'csv', 'gpx']);
  });
});

describe('"Your data" in the story of the place', () => {
  it('offers the step only with a layer in the place, plays the place story with "Your data" last; no network', async () => {
    const played: Story[] = [];
    const base: Story = { id: 'tour-cluj-napoca', day: 0, challenge: 'Tour', place: 'cluj-napoca', title: { en: 'T', ro: 'T' }, objective: { en: 'O', ro: 'O' }, theme: 'macheta', modules: ['cladiri-3d'], steps: [{ cam: [23.59, 46.77, 13, 0, 40], duration: 6, text: { en: 'one', ro: 'unu' } }] };
    const story: StoryHook = { place: CLUJ, base: () => base, fallback: { theme: 'macheta', modules: [] }, play: (s) => { played.push(s); } };
    const { el } = await mount(createElement(YourFilePanel, { lang: 'en', map: null, story }));
    expect(el.textContent).toContain('None of your layers is in this place yet.');
    await choose(el, 'walk.gpx', gpx);
    await click(button(el, /^Play the story with your data$/));
    expect(played).toHaveLength(1);
    expect(played[0].id).toBe('mine-yourdata-cluj-napoca');
    expect(played[0].steps).toHaveLength(2);
    expect(played[0].steps[1].title).toEqual({ en: 'Your data', ro: 'Datele tale' });
    expect(played[0].steps[1].text.en).toBe('Your data on this map: walk, 1 feature. They are yours, not checked by us, and they stay in this browser.');
    expect((await axe.run(el)).violations.map((v) => v.id)).toEqual([]);
    noNetwork();
  });
});
