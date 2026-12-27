// @vitest-environment happy-dom
// The default relief of the 3D map (core/default-relief.ts): the terrain layer's row, unticked, says why the ground is
// raised without it; nothing is said once the layer is on, or when the map is flat.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { LayerPanel } from './LayerPanel';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mod = (id: string) => ({ id, title: { en: id, ro: id }, requires: [id], credits: () => ['osm'], layers: () => [], counted: false }) as unknown as OdModule;
const place = { id: 'p', sources: {}, credits: {} } as unknown as Place;

async function boxes(o: { activeIds?: string[]; defaultRelief?: boolean; lang?: 'en' | 'ro' }) {
  const el = document.createElement('main'); document.body.append(el);
  const root = createRoot(el);
  await act(async () => { root.render(createElement(LayerPanel, { available: [mod('relief'), mod('names')], activeIds: [], place, theme: {} as Theme, lang: 'en', onToggle: () => {}, onInspect: () => {}, ...o })); });
  const said = (id: string) => { const by = el.querySelector(`#l-${id}`)!.getAttribute('aria-describedby'); return by ? el.querySelector(`#${by}`)?.textContent ?? 'missing' : null; };
  const out = { relief: said('relief'), names: said('names'), checked: el.querySelector<HTMLInputElement>('#l-relief')!.checked };
  act(() => root.unmount()); el.remove();
  return out;
}

describe('the terrain row under the default relief', () => {
  it('stays unticked and says that the ground is already raised', async () => {
    expect(await boxes({ defaultRelief: true })).toEqual({ relief: expect.stringContaining('true heights'), names: null, checked: false });
    expect((await boxes({ defaultRelief: true, lang: 'ro' })).relief).toContain('înălțimile reale');
  });
  it('says nothing with the layer on or with no default relief', async () => {
    expect((await boxes({ defaultRelief: true, activeIds: ['relief'] })).relief).toBeNull();
    expect((await boxes({})).relief).toBeNull();
  });
});
