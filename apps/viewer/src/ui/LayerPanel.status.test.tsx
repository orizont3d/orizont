// @vitest-environment happy-dom
// The layer's status in its switch, from its own metadata; absent without the flag.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { LayerPanel } from './LayerPanel';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mod = (id: string, meta: Partial<OdModule> = {}) => ({ id, title: { en: id.toUpperCase(), ro: id }, requires: [id], credits: () => ['osm'], layers: () => [], counted: false, ...meta }) as unknown as OdModule;
const place = { id: 'p', sources: {}, credits: {} } as unknown as Place;
const MODS = [mod('flood', { status: 'official' }), mod('noise', { simulation: { en: ['a', 'b', 'c'], ro: ['a', 'b', 'c'] } }), mod('names')];

async function render(lang: 'en' | 'ro' = 'en') {
  const el = document.createElement('main'); document.body.append(el);
  const root = createRoot(el);
  await act(async () => { root.render(createElement(LayerPanel, { available: MODS, activeIds: ['flood'], place, theme: {} as Theme, lang, onToggle: () => {}, onInspect: () => {} })); });
  return { el, done: () => { act(() => root.unmount()); el.remove(); } };
}
const label = (el: HTMLElement, id: string) => el.querySelector(`label[for="l-${id}"]`)!.textContent;
afterEach(() => history.replaceState(null, '', '/'));

describe('the layer status in the switch', () => {
  it('is absent without ?f=statut-strat', async () => {
    const r = await render();
    expect(r.el.querySelector('.layer-status')).toBeNull();
    r.done();
  });
  it('with the flag: Official / Modeled from the metadata, nothing for a layer that does not say, in the name a screen reader hears', async () => {
    history.replaceState(null, '', '/?f=statut-strat');
    const r = await render();
    expect(label(r.el, 'flood')).toBe('FLOOD, Official');
    expect(label(r.el, 'noise')).toBe('NOISE, Modeled');
    expect(label(r.el, 'names')).toBe('NAMES');
    const res = await axe.run(r.el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
    r.done();
  });
  it('in Romanian', async () => {
    history.replaceState(null, '', '/?f=statut-strat');
    const r = await render('ro');
    expect(label(r.el, 'noise')).toBe('noise, Modelat');
    r.done();
  });
});
