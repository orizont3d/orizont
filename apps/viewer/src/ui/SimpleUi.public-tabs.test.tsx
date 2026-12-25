// @vitest-environment happy-dom
// The public build's panels are Stories, Layers and Data. On a wide screen the top bar's strip has the three tabs
// (Layers and Data open on the right, as in a full build); the Data panel says where the data comes from (the about
// page's credits). On a narrow screen one sheet holds the three tabs (APG tabs). Analyses and Time stay out of the
// public build.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ToolProps } from './ToolColumn';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.unstubAllEnvs(); vi.resetModules(); });
const noop = () => {};
const tools = (): ToolProps => ({
  cam: { lng: 23.59, lat: 46.77, zoom: 13, bearing: 0, pitch: 50 }, lang: 'en', layersOpen: true, fullscreen: false, photo: false,
  onCamera: noop, onLayers: noop, onData: noop, onFullscreen: noop, onPhoto: noop,
} as ToolProps);

async function mount(narrow: boolean, width = narrow ? 390 : 1440) {
  vi.stubEnv('VITE_PUBLIC', '1');
  vi.resetModules();
  const w = window as unknown as { happyDOM: { setViewport(v: { width: number; height: number }): void; setURL(u: string): void } };
  w.happyDOM.setViewport({ width, height: 900 });
  w.happyDOM.setURL('https://example.org/app/?place=cluj-napoca');
  const ui = await import('../core/ui-simple');
  ui.resetPanels(window.location.search);
  const { PanelTabs, SimplePanels } = await import('./SimplePanels');
  host = document.createElement('div'); host.className = 'app-shell'; document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement('div', null,
      createElement(PanelTabs, { lang: 'en', where: 'top' }),
      createElement(SimplePanels, { lang: 'en', narrow, stories: createElement('section', { className: 'panel stories' }, 'The stories'), layers: createElement('section', { className: 'panel layers' }, 'The layers'), inspector: null, timeControl: createElement('div', { className: 'panel time-control' }, 'Time card'), tools: tools() })));
  });
  return { h: host, ui };
}

describe('the public build\'s panels', () => {
  it('wide: the strip has Stories, Layers and Data; Layers opens on the right; Data says where the data comes from', async () => {
    const { h } = await mount(false);
    expect([...h.querySelectorAll('.hud-tabs .od-tab')].map((b) => b.getAttribute('data-tour'))).toEqual(['stories', 'layers', 'data']);
    expect(h.querySelector('#od-panel-analyses, #od-panel-time')).toBeNull();
    const layers = h.querySelector<HTMLButtonElement>('.hud-tabs .od-tab[data-tour="layers"]')!;
    expect(layers.getAttribute('aria-expanded')).toBe('false');
    expect(layers.getAttribute('aria-controls')).toBe('od-panel-layers');
    await act(async () => { layers.click(); });
    expect(layers.getAttribute('aria-expanded')).toBe('true');
    expect(h.querySelector<HTMLElement>('#od-panel-layers')?.hidden).toBe(false);
    await act(async () => { h.querySelector<HTMLButtonElement>('.hud-tabs .od-tab[data-tour="data"]')!.click(); });
    const data = h.querySelector<HTMLElement>('#od-panel-data')!;
    expect(data.hidden).toBe(false);
    expect(h.querySelector<HTMLElement>('#od-panel-layers')?.hidden).toBe(true);
    const sources = [...data.querySelectorAll('a')].find((a) => /Where the data comes from/.test(a.textContent ?? ''));
    expect(sources?.getAttribute('href')).toBe('about.html#credits');
  });
  it('narrow: one sheet with the three tabs inside (APG tabs), no bottom bar', async () => {
    const { h } = await mount(true);
    await vi.waitFor(() => { if (!h.querySelector('.tab-sheet')) throw new Error('the sheet is not in the page yet'); }, { timeout: 5000, interval: 20 });
    const tabs = [...h.querySelectorAll('.tab-sheet [role="tab"]')];
    expect(tabs.map((t) => t.textContent)).toEqual(['Stories', 'Layers', 'Data']);
    expect(h.querySelector('.tab-sheet [role="tablist"]')).not.toBeNull();
    expect(tabs.filter((t) => t.getAttribute('tabindex') !== '-1')).toHaveLength(1);
    expect(h.querySelector('.od-bottom-bar')).toBeNull();
  });
});
