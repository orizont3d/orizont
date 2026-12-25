// @vitest-environment happy-dom
// 1. "Stories does nothing": the point's card was in the Stories region but without the panel's frame (the region of
//    the simple interface is `display: contents`), so it sat in the page's flow under the map, open and never seen.
//    The card now brings the frame the story list has (`panel stories`); it opens by itself after a click on the map
//    and after a reloaded link, and the Stories tab closes and opens it.
// 1b. A second point (its place opens on its own theme) or a theme change: the new style keeps our sources but drops
//    their layers, and the circle and the hexagons were drawn again only when their SOURCE was missing.
// 3. A point opens with the land cover on (its module, when this build has it and the point's file is served).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPanels, isOpen, resetPanels } from '../core/ui-simple';
import { putLocPlace } from '../core/loc-open';
import { LOC_OPEN_MODULES, locPlace } from '../core/loc-place';
import { LOC_STORY_MODULES } from '../core/loc-story';
import { modules as allModules } from '../core/modules';
import { PanelTabs, SimplePanels, panelDomId, tabDomId } from '../ui/SimplePanels';
import type { ToolProps } from '../ui/ToolColumn';
import type { AppState } from '../core/types';

vi.mock('./loc-figures-read', async (orig) => ({ ...(await orig<typeof import('./loc-figures-read')>()), locFiguresFor: async () => ({}) }));
vi.mock('./h3-figures-read', async (orig) => ({
  ...(await orig<typeof import('./h3-figures-read')>()),
  readH3: () => new Promise(() => { /* held by app/h3-panel.test.tsx */ }),
  resolveBoundary: async () => null,
}));
import { drawArea, drawHexes, drawingMissing, LocPanel, LocWatch, locOpenModules, openPoint, type LocDeps } from './loc-view';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const tools = (): ToolProps => ({
  cam: { lng: -85.14, lat: 32.7, zoom: 13, bearing: 0, pitch: 0 }, lang: 'en', layersOpen: true, fullscreen: false, photo: false,
  onCamera: noop, onLayers: noop, onData: noop, onFullscreen: noop, onPhoto: noop, onSky: noop, onProfile: noop, onCatalog: noop, onUserData: noop,
  onIsovist: noop, onPlaceCard: noop, onBuilding: noop, onQuiz: noop, onReport: noop, onKeys: noop, onDrive: noop, onPlan: noop, onAsk: undefined,
});
const deps = (over: Partial<LocDeps> = {}) => ({ home: false, lang: 'en' as const, pickPlace: vi.fn(), setStartCard: vi.fn(), ...over });

let root: Root | null = null, host: HTMLElement | null = null;
function mount(url: string) {
  const w = window as unknown as { happyDOM: { setViewport(v: { width: number; height: number }): void; setURL(u: string): void } };
  w.happyDOM.setViewport({ width: 1440, height: 900 });
  w.happyDOM.setURL(url);
  resetPanels(window.location.search);
  host = document.createElement('div'); host.className = 'app-shell'; document.body.appendChild(host);
  root = createRoot(host);
}
const render = async (node: React.ReactNode) => { await act(async () => { root!.render(<>{node}</>); }); };
beforeEach(() => { localStorage.clear(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const first = () => putLocPlace(locPlace({ lat: 32.6968, lon: -85.141 }, { name: 'Valley', lat: 32.8188, lon: -85.1816, country: 'US' }), { nearest: 'done' });
const second = () => putLocPlace(locPlace({ lat: 32.7366, lon: -85.1302 }, { name: 'Valley', lat: 32.8188, lon: -85.1816, country: 'US' }), { nearest: 'done' });

/** The app's stage for a point: the Stories tab, the panels with the point's card where the story cards are, LocWatch. */
const stage = (state: AppState, d: LocDeps, card: boolean) => (
  <>
    <PanelTabs lang="en" where="top" />
    <SimplePanels lang="en" narrow={false} tools={tools()} layers={null} inspector={null} timeControl={null}
      stories={card ? <LocPanel key={state.place} placeId={state.place} lang="en" deps={d} onStory={noop} /> : <aside className="panel stories"><p>The stories</p></aside>} />
    <LocWatch state={state} update={noop} mapInst={null} lang="en" deps={d} storyOpen={false} />
  </>
);
const pointState = (id: string, over: Partial<AppState> = {}): AppState => ({ place: id, theme: 'noapte', modules: [], view: 'map', ...over } as AppState);

describe('1. the point\'s card is seen in the Stories panel', () => {
  it('after a click on the map: the panel opens by itself, the card in the Stories frame; the tab closes and opens it', async () => {
    const lp = first();
    mount(`https://example.org/?place=${lp.place.id}&f=loc`);
    await render(stage(pointState(lp.place.id), deps(), true));
    const tab = document.getElementById(tabDomId('stories', 'top')) as HTMLButtonElement;
    const region = document.getElementById(panelDomId('stories'))!;
    expect(tab.getAttribute('aria-expanded')).toBe('true');
    expect(region.hidden).toBe(false);
    // the frame: the positioned, painted rail of index.css (`.panel` + `.stories`), as the story list's
    const frame = region.querySelector('aside.panel.stories');
    expect(frame).not.toBeNull();
    expect(frame!.querySelector('h2')?.textContent).toBe('Valley');
    expect(frame!.getAttribute('aria-labelledby')).toBe('loc-panel-h');
    expect([...frame!.querySelectorAll('button')].some((b) => b.textContent === 'First tour')).toBe(true);
    await act(async () => { tab.click(); });
    expect(tab.getAttribute('aria-expanded')).toBe('false');
    expect(region.hidden).toBe(true);
    await act(async () => { tab.click(); });
    expect(region.hidden).toBe(false);
    expect(region.querySelector('aside.panel.stories h2')?.textContent).toBe('Valley');
  });
  it('the start screen opens the point (land cover on), then the card shows without a click', async () => {
    // core/initial-state.ts reads `place=loc-...` back as its point, on the start screen
    const url = 'https://example.org/?place=loc-n32.6968-w85.1410&theme=noapte&cam=-85.14100,32.69680,13.00,0,0&loc=32.6968,-85.1410&f=loc';
    mount(url);
    const d = deps({ home: true });
    await render(stage(pointState('loc-n32.6968-w85.1410', { home: true, loc: { lat: 32.6968, lon: -85.141 } }), d, false));
    expect(d.pickPlace).toHaveBeenCalledWith('loc-n32.6968-w85.1410', undefined, { modules: ['acoperire'], loc: { lat: 32.6968, lon: -85.141 } });
    expect(isOpen(getPanels(), 'stories')).toBe(false);
    // pickPlace's answer: the map of the point
    await render(stage(pointState('loc-n32.6968-w85.1410', { loc: { lat: 32.6968, lon: -85.141 }, modules: ['acoperire'] }), d, true));
    expect(isOpen(getPanels(), 'stories')).toBe(true);
    expect(document.querySelector(`#${panelDomId('stories')} aside.panel.stories h2`)?.textContent).toBe('Valley');
  });
  it('a second point opens the panel again, its own card, its own name', async () => {
    const a = first(), b = second();
    mount(`https://example.org/?place=${a.place.id}&f=loc`);
    const d = deps();
    await render(stage(pointState(a.place.id), d, true));
    await act(async () => { (document.getElementById(tabDomId('stories', 'top')) as HTMLButtonElement).click(); });
    expect(isOpen(getPanels(), 'stories')).toBe(false);
    await render(stage(pointState(b.place.id, { theme: 'civic' }), d, true));
    expect(isOpen(getPanels(), 'stories')).toBe(true);
    const frame = document.querySelector(`#${panelDomId('stories')} aside.panel.stories`)!;
    expect(frame.querySelector('h2')?.textContent).toBe('Valley');
    expect(frame.textContent).toContain('32.7366');
  });
});

/** A map whose style was swapped: the sources carried over (map/clip-plan.ts carryOwn), the layers dropped. */
function swappedMap(carried: string[]) {
  const sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>(carried.map((id) => [id, { setData: vi.fn() }]));
  const layers = new Set<string>();
  return {
    layers, sources,
    getStyle: () => ({}),
    getSource: (id: string) => sources.get(id),
    getLayer: (id: string) => (layers.has(id) ? { id } : undefined),
    addSource: (id: string) => { if (sources.has(id)) throw new Error(`Source "${id}" already exists.`); sources.set(id, { setData: vi.fn() }); },
    addLayer: (l: { id: string; source: string }) => { if (!sources.has(l.source)) throw new Error('no source'); layers.add(l.id); },
  };
}

describe('1b. a new style (a second point, a theme) keeps the circle and the hexagons', () => {
  it('the circle: its source carried over, its layers put back', () => {
    const m = swappedMap(['loc:area']);
    expect(drawingMissing(m as never, 'loc:area', ['loc:area-casing', 'loc:area-line'])).toBe(true);
    drawArea(m as never, second());
    expect([...m.layers]).toEqual(['loc:area-casing', 'loc:area-line']);
    expect(m.sources.get('loc:area')!.setData).toHaveBeenCalledTimes(1);
    expect(drawingMissing(m as never, 'loc:area', ['loc:area-casing', 'loc:area-line'])).toBe(false);
    drawArea(m as never, second());   // once there, nothing is added twice
    expect(m.layers.size).toBe(2);
  });
  it('the hexagons: the same', () => {
    const m = swappedMap(['loc:h3']);
    drawHexes(m as never, { type: 'FeatureCollection', features: [] });
    expect([...m.layers]).toEqual(['loc:h3-casing', 'loc:h3-line']);
  });
  it('a first drawing on a fresh style still adds the source and its layers; none adds nothing', () => {
    const m = swappedMap([]);
    drawArea(m as never, null);
    expect(m.sources.size).toBe(0);
    drawArea(m as never, first());
    expect(m.sources.has('loc:area')).toBe(true);
    expect(m.layers.size).toBe(2);
  });
});

describe('3. a point opens with the land cover on', () => {
  it('the place offers the land cover\'s module when the planet file is served; openPoint turns it on', () => {
    const lp = first();
    expect(lp.place.sources.landcover?.cascade?.name).toBe('ESA WorldCover 10 m');
    expect(lp.place.modules).toEqual(['acoperire']);
    expect(locOpenModules(lp)).toEqual(['acoperire']);
    const d = deps();
    openPoint(32.6968, -85.141, d);
    expect(d.pickPlace).toHaveBeenCalledWith(lp.place.id, undefined, { modules: ['acoperire'], loc: lp.loc });
  });
  it('the module is the First tour\'s own; a build without it opens with no layer', () => {
    expect(LOC_OPEN_MODULES.landcover).toBe(LOC_STORY_MODULES.landcover);
    const lp = first();
    const had = allModules.acoperire;
    delete (allModules as Record<string, unknown>).acoperire;
    try { expect(locOpenModules(lp)).toEqual([]); } finally { allModules.acoperire = had; }
  });
  it('no land cover file for the point: no module offered (null over wrong)', () => {
    const lp = locPlace({ lat: 32.6968, lon: -85.141 }, null, { registry: { layers: {} } as never });
    expect(lp.place.sources.landcover).toBeUndefined();
    expect(lp.place.modules).toEqual([]);
  });
});
