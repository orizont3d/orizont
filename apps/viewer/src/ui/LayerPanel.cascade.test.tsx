// @vitest-environment happy-dom
// A layer with no own data here is listed apart with its cascade answer (global, or data unavailable with the
// reason); without the `cascade` prop (a place with its data) the panel is as before.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { LayerPanel } from './LayerPanel';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';
import type { LayerManifest, Manifest } from '@orizont3d/data/manifest';
import { splitByCascade } from '../core/layer-cascade/resolve';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mod = (id: string, req: string) => ({ id, title: { en: id.toUpperCase(), ro: id }, requires: [req], credits: () => ['osm'], layers: () => [], counted: false }) as unknown as OdModule;
const place = { id: 'botosani', sources: { trees: { kind: 'pmtiles', url: 'data/botosani/trees.pmtiles' }, transit: { kind: 'pmtiles', url: 'data/botosani/transit.pmtiles' }, pois: { kind: 'pmtiles', url: 'data/botosani/pois.pmtiles' } }, credits: {} } as unknown as Place;
// the pipeline writes `empty: true` (a boolean) in stats for a layer with no feature
const EMPTY = { source: 'osm', license: 'ODbL', extracted: '', count: 0, files: {}, stats: { empty: true } } as unknown as LayerManifest;

async function render(cascade?: Parameters<typeof LayerPanel>[0]['cascade'], lang: 'en' | 'ro' = 'en') {
  const el = document.createElement('div'); document.body.append(el);
  const root = createRoot(el);
  await act(async () => { root.render(createElement(LayerPanel, { available: [mod('servicii', 'pois')], activeIds: [], place, theme: {} as Theme, lang, onToggle: () => {}, onInspect: () => {}, cascade })); });
  return { el, done: () => { act(() => root.unmount()); el.remove(); } };
}

describe('the layer panel: the cascade group', () => {
  it('is absent when every layer has its own data', async () => {
    const r = await render(undefined);
    expect(r.el.querySelector('.cascade-group')).toBeNull();
    r.done();
  });
  it('lists trees of Botosani as global, modeled and transit as data unavailable, each with its reason, accessible', async () => {
    const s = splitByCascade([mod('copaci', 'trees'), mod('transport', 'transit')], place, { trees: EMPTY, transit: EMPTY } as Manifest, { local: true });
    expect(s.local).toEqual([]);
    const r = await render([...s.global, ...s.unavailable]);
    const rows = [...r.el.querySelectorAll('.cascade-row')];
    expect(rows.map((x) => x.querySelector('.cascade-name')!.textContent)).toEqual(['COPACI', 'TRANSPORT']);
    expect(rows[0].getAttribute('data-treapta')).toBe('modeled');
    expect(rows[0].textContent).toContain('Global, modeled: Meta / WRI canopy height 1 m (CC BY 4.0, tier A)');
    expect(rows[1].textContent).toContain('Data unavailable: no global set of transit lines exists');
    expect(rows[1].querySelector('.source-tag')!.textContent).toBe('UNAVAILABLE');
    expect(r.el.querySelectorAll('.cascade-row input').length).toBe(0);
    const res = await axe.run(r.el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
    r.done();
  });
  it('a layer whose global copy is served says so with its step, licence and tier (Romanian too)', async () => {
    const s = splitByCascade([mod('puncte', 'pois')], place, { pois: EMPTY } as Manifest, { local: true });
    const r = await render(s.global, 'ro');
    const row = r.el.querySelector('.cascade-row')!;
    expect(row.getAttribute('data-treapta')).toBe('global');
    expect(row.textContent).toContain('Global: OpenFreeMap planet (OpenStreetMap points of interest) (ODbL 1.0, nivel A), desenat de harta de bază');
    r.done();
  });
  it('A row the map draws from its global file has a checkbox (keyboard, label, described by its step)', async () => {
    const s = splitByCascade([mod('copaci', 'trees'), mod('transport', 'transit')], place, { trees: EMPTY, transit: EMPTY } as Manifest, { local: true });
    const toggled: [string, boolean][] = [];
    const el = document.createElement('div'); document.body.append(el);
    const root = createRoot(el);
    await act(async () => { root.render(createElement(LayerPanel, { available: [mod('servicii', 'pois')], activeIds: [], place, theme: {} as Theme, lang: 'en', onToggle: (m: OdModule, on: boolean) => toggled.push([m.id, on]), onInspect: () => {}, cascade: [...s.global.map((r) => ({ ...r, drawn: true })), ...s.unavailable] })); });
    const boxes = [...el.querySelectorAll<HTMLInputElement>('.cascade-row input[type=checkbox]')];
    expect(boxes.length).toBe(1);
    expect(el.querySelector(`label[for="${boxes[0].id}"]`)!.textContent).toBe('COPACI');
    expect(el.querySelector(`#${boxes[0].getAttribute('aria-describedby')}`)!.textContent).toContain('Global, modeled');
    await act(async () => { boxes[0].click(); });
    expect(toggled).toEqual([['copaci', true]]);
    const res = await axe.run(el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
    act(() => root.unmount()); el.remove();
  });
});
