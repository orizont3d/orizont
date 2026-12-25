import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { setLiteOn } from '../core/lite-mode';
import { applyLite, floorLabels, floorTextSize, installLite, liteUndrawn } from './lite-map';

type Layer = { id: string; type: string; paint?: Record<string, unknown>; layout?: Record<string, unknown>; render?: (...a: unknown[]) => unknown; prerender?: (...a: unknown[]) => unknown };

/** A map that only keeps what it is told: the layers, the calls, the handlers' state. */
function fakeMap(width = 390) {
  const layers: Layer[] = [];
  const calls: [string, ...unknown[]][] = [];
  const listeners: Record<string, (() => void)[]> = {};
  const handler = () => { const h = { on: true, rot: true, enable: () => { h.on = true; }, disable: () => { h.on = false; }, enableRotation: () => { h.rot = true; }, disableRotation: () => { h.rot = false; } }; return h; };
  const m = {
    layers, calls, listeners,
    dragRotate: handler(), touchZoomRotate: handler(), touchPitch: handler(), keyboard: handler(),
    addLayer(l: Layer, before?: string) { layers.push({ ...l, paint: { ...(l.paint ?? {}) } }); calls.push(['addLayer', l.id, before]); return m; },
    getLayer(id: string) { return layers.find((l) => l.id === id); },
    getStyle() { return { layers }; },
    setPaintProperty(id: string, prop: string, value: unknown) { const l = layers.find((x) => x.id === id); if (l) (l.paint ??= {})[prop] = value; calls.push(['setPaintProperty', id, prop, value]); return m; },
    getPaintProperty(id: string, prop: string) { return layers.find((x) => x.id === id)?.paint?.[prop]; },
    terrain: null as unknown, projection: { type: 'globe' } as unknown, pitch: 60, zoom: 15,
    setTerrain(o: unknown) { calls.push(['setTerrain', o]); m.terrain = o; return m; },
    setProjection(o: unknown) { calls.push(['setProjection', o]); m.projection = o; return m; },
    getTerrain() { return m.terrain; },
    getProjection() { return m.projection; },
    getPitch() { return m.pitch; },
    getZoom() { return m.zoom; },
    jumpTo(o: unknown) { calls.push(['jumpTo', o]); return m; },
    easeTo(o: unknown) { calls.push(['easeTo', o]); return m; },
    flyTo(o: unknown) { calls.push(['flyTo', o]); return m; },
    rotateTo(b: number) { calls.push(['rotateTo', b]); return m; },
    setMaxPitch(p: unknown) { calls.push(['setMaxPitch', p]); return m; },
    setPitch(p: number) { calls.push(['setPitch', p]); return m; },
    setBearing(b: number) { calls.push(['setBearing', b]); return m; },
    on(ev: string, fn: () => void) { (listeners[ev] ??= []).push(fn); return m; },
    stop() { calls.push(['stop']); return m; },
    triggerRepaint() { /* nothing to draw */ },
    getContainer() { return { clientWidth: width }; },
  };
  return m;
}
const as = (m: ReturnType<typeof fakeMap>) => m as unknown as MLMap;
const last = (m: ReturnType<typeof fakeMap>, name: string) => [...m.calls].reverse().find((c) => c[0] === name);
const extrusion = (id: string): Layer => ({ id, type: 'fill-extrusion', paint: { 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'min_height'], 'fill-extrusion-color': '#888' } });

afterEach(() => setLiteOn(false));

describe('the net with the mode off', () => {
  it('passes every call through unchanged', () => {
    const m = fakeMap(); installLite(as(m));
    as(m).addLayer(extrusion('od:cladiri-3d') as never);
    expect(m.getLayer('od:cladiri-3d')!.paint!['fill-extrusion-height']).toEqual(['get', 'height']);
    as(m).setTerrain({ source: 'cluj/terrain', exaggeration: 1.4 });
    expect(last(m, 'setTerrain')![1]).toEqual({ source: 'cluj/terrain', exaggeration: 1.4 });
    as(m).setProjection({ type: 'globe' });
    expect(last(m, 'setProjection')![1]).toEqual({ type: 'globe' });
    as(m).flyTo({ center: [23.6, 46.77], zoom: 15, bearing: 166, pitch: 60 });
    expect(last(m, 'flyTo')![1]).toEqual({ center: [23.6, 46.77], zoom: 15, bearing: 166, pitch: 60 });
    as(m).rotateTo(90);
    expect(last(m, 'rotateTo')![1]).toBe(90);
    as(m).setMaxPitch(110);
    expect(last(m, 'setMaxPitch')![1]).toBe(110);
    const render = vi.fn();
    as(m).addLayer({ id: 'three:bloom', type: 'custom', render } as never);
    m.getLayer('three:bloom')!.render!();
    expect(render).toHaveBeenCalledTimes(1);
  });
  it('is put on once', () => {
    const m = fakeMap(); installLite(as(m));
    const first = as(m).addLayer;
    installLite(as(m));
    expect(as(m).addLayer).toBe(first);
  });
});

describe('the net with the mode on', () => {
  it('an extrusion is added at height 0 in its own colors, and stays there when an effect sets its height', () => {
    const m = fakeMap(); installLite(as(m)); setLiteOn(true);
    as(m).addLayer(extrusion('od:cladiri-3d') as never);
    const l = m.getLayer('od:cladiri-3d')!;
    expect(l.type).toBe('fill-extrusion');
    expect(l.paint).toMatchObject({ 'fill-extrusion-height': 0, 'fill-extrusion-base': 0, 'fill-extrusion-color': '#888' });
    as(m).setPaintProperty('od:cladiri-3d', 'fill-extrusion-height', ['*', 0.5, ['get', 'height']] as never);
    expect(l.paint!['fill-extrusion-height']).toBe(0);
    // read back, the effect sees what it asked for (it may scale it and set it again)
    expect(as(m).getPaintProperty('od:cladiri-3d', 'fill-extrusion-height')).toEqual(['*', 0.5, ['get', 'height']]);
    expect(as(m).getPaintProperty('od:cladiri-3d', 'fill-extrusion-base')).toEqual(['get', 'min_height']);
    as(m).setPaintProperty('od:cladiri-3d', 'fill-extrusion-color', '#f00');
    expect(l.paint!['fill-extrusion-color']).toBe('#f00');
  });
  it('no terrain, Mercator, a flat camera, no turn, no tilt', () => {
    const m = fakeMap(); installLite(as(m)); setLiteOn(true);
    as(m).setTerrain({ source: 'cluj/terrain', exaggeration: 1.4 });
    expect(last(m, 'setTerrain')![1]).toBeNull();
    as(m).setProjection({ type: 'globe' });
    expect(last(m, 'setProjection')![1]).toEqual({ type: 'mercator' });
    as(m).flyTo({ center: [23.6, 46.77], zoom: 15, bearing: 166, pitch: 60, duration: 2500 });
    expect(last(m, 'flyTo')![1]).toEqual({ center: [23.6, 46.77], zoom: 14.5, bearing: 0, pitch: 0, duration: 2500 });
    as(m).jumpTo({ center: [23.6, 46.77], zoom: 13, bearing: 20, pitch: 45, elevation: 350 } as never);
    expect(last(m, 'jumpTo')![1]).toEqual({ center: [23.6, 46.77], zoom: 12.75, bearing: 0, pitch: 0 });
    as(m).easeTo({ center: [23.6, 46.77], duration: 600 });
    expect(last(m, 'easeTo')![1]).toEqual({ center: [23.6, 46.77], duration: 600 });
    const before = m.calls.length;
    as(m).rotateTo(90);
    expect(m.calls.length).toBe(before);
    as(m).setMaxPitch(110); expect(last(m, 'setMaxPitch')![1]).toBe(0);
    as(m).setPitch(60); expect(last(m, 'setPitch')![1]).toBe(0);
    as(m).setBearing(45); expect(last(m, 'setBearing')![1]).toBe(0);
  });
  it('a Three.js layer mounts but draws nothing; the split of the sound day still draws', () => {
    const m = fakeMap(); installLite(as(m)); setLiteOn(true);
    const render = vi.fn(), prerender = vi.fn(), scissor = vi.fn();
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    as(m).addLayer({ id: 'three:test-volumes', type: 'custom', render, prerender } as never);
    as(m).addLayer({ id: 'split:est-on', type: 'custom', render: scissor } as never);
    const l = m.getLayer('three:test-volumes')!;
    l.render!(); l.render!(); l.prerender!();
    m.getLayer('split:est-on')!.render!();
    expect(render).not.toHaveBeenCalled();
    expect(prerender).not.toHaveBeenCalled();
    expect(scissor).toHaveBeenCalledTimes(1);
    expect(liteUndrawn()).toContain('three:test-volumes');
    expect(info).toHaveBeenCalledTimes(1);
    setLiteOn(false);
    l.render!();
    expect(render).toHaveBeenCalledTimes(1);
    info.mockRestore();
  });
});

describe('applyLite: switching while the map is up', () => {
  it('flattens what is there, and gives the heights back with the 3D', () => {
    const m = fakeMap(); installLite(as(m));
    as(m).addLayer(extrusion('od:cladiri-3d') as never);
    as(m).addLayer({ id: 'building-3d', type: 'fill-extrusion', paint: { 'fill-extrusion-height': 12 } } as never);
    setLiteOn(true); applyLite(as(m), true);
    expect(m.getLayer('od:cladiri-3d')!.paint).toMatchObject({ 'fill-extrusion-height': 0, 'fill-extrusion-base': 0 });
    expect(m.getLayer('building-3d')!.paint!['fill-extrusion-height']).toBe(0);
    expect(last(m, 'setMaxPitch')![1]).toBe(0);
    expect(last(m, 'setTerrain')![1]).toBeNull();
    expect(last(m, 'setProjection')![1]).toEqual({ type: 'mercator' });
    // the view it had, flat: north up, the zoom stepped back by half the tilt's foreshortening (pitch 60: 0.5)
    expect(m.calls.find((c) => c[0] === 'jumpTo')![1]).toEqual({ pitch: 0, bearing: 0, zoom: 14.5 });
    expect([m.dragRotate.on, m.touchPitch.on, m.touchZoomRotate.rot, m.keyboard.rot]).toEqual([false, false, false, false]);
    // an effect asks for another height meanwhile: kept for the way back
    as(m).setPaintProperty('building-3d', 'fill-extrusion-height', 30);
    setLiteOn(false); applyLite(as(m), false);
    expect(m.getLayer('od:cladiri-3d')!.paint).toMatchObject({ 'fill-extrusion-height': ['get', 'height'], 'fill-extrusion-base': ['get', 'min_height'] });
    expect(m.getLayer('building-3d')!.paint!['fill-extrusion-height']).toBe(30);
    expect(last(m, 'setMaxPitch')![1]).toBe(85);
    expect([m.dragRotate.on, m.touchPitch.on, m.touchZoomRotate.rot, m.keyboard.rot]).toEqual([true, true, true, true]);
  });
  it("a new basemap's own 3D buildings are flattened when its style loads", () => {
    const m = fakeMap(); installLite(as(m)); setLiteOn(true); applyLite(as(m), true);
    m.layers.push({ id: 'building-3d', type: 'fill-extrusion', paint: { 'fill-extrusion-height': ['get', 'render_height'] } });
    for (const fn of m.listeners['style.load'] ?? []) fn();
    expect(m.getLayer('building-3d')!.paint!['fill-extrusion-height']).toBe(0);
  });
  it('does nothing on a map without the net (an export)', () => {
    const m = fakeMap(); setLiteOn(true);
    expect(applyLite(as(m), true)).toBe(false);
    expect(m.calls).toEqual([]);
  });
  it('gives back the terrain and the projection the map had, or the last ones asked for while flat', () => {
    const m = fakeMap(); installLite(as(m));
    as(m).setTerrain({ source: 'cluj/terrain', exaggeration: 1.4 });
    setLiteOn(true); applyLite(as(m), true);
    expect(m.terrain).toBeNull();
    expect(m.projection).toEqual({ type: 'mercator' });
    setLiteOn(false); applyLite(as(m), false);
    expect(m.terrain).toEqual({ source: 'cluj/terrain', exaggeration: 1.4 });
    expect(m.projection).toEqual({ type: 'globe' });
    // a theme change while flat asks for another terrain: that one comes back
    setLiteOn(true); applyLite(as(m), true);
    as(m).setTerrain({ source: 'cluj/terrain', exaggeration: 2 });
    as(m).setProjection({ type: 'mercator' });
    expect(m.terrain).toBeNull();
    setLiteOn(false); applyLite(as(m), false);
    expect(m.terrain).toEqual({ source: 'cluj/terrain', exaggeration: 2 });
    expect(m.projection).toEqual({ type: 'mercator' });
  });
  it('a Three.js layer mounted before the net was put on is guarded too', () => {
    const m = fakeMap();
    const render = vi.fn();
    const impl = { id: 'three:early', type: 'custom', render };
    m.layers.push(impl as never);
    (m as unknown as { getLayer: (id: string) => unknown }).getLayer = (id: string) => (id === 'three:early' ? { id, type: 'custom', implementation: impl } : m.layers.find((l) => l.id === id));
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    installLite(as(m)); setLiteOn(true); applyLite(as(m), true);
    impl.render();
    expect(render).not.toHaveBeenCalled();
    setLiteOn(false); applyLite(as(m), false);
    impl.render();
    expect(render).toHaveBeenCalledTimes(1);
    info.mockRestore();
  });
});

describe('the text floor of our own labels on a narrow screen', () => {
  it('numbers and zoom stops come up to 16, larger ones stay', () => {
    expect(floorTextSize(11)).toBe(16);
    expect(floorTextSize(18)).toBe(18);
    expect(floorTextSize(['interpolate', ['linear'], ['zoom'], 10, 10, 14, 13, 18, 20])).toEqual(['interpolate', ['linear'], ['zoom'], 10, 16, 14, 16, 18, 20]);
    expect(floorTextSize(['step', ['zoom'], 10, 12, 12, 15, 22])).toEqual(['step', ['zoom'], 16, 12, 16, 15, 22]);
    expect(floorTextSize(['get', 'size'])).toEqual(['get', 'size']);
  });
  it('only our own text layers', () => {
    expect(floorLabels({ id: 'od:cartiere-nume', type: 'symbol', layout: { 'text-field': ['get', 'name'], 'text-size': 11 } }).layout).toMatchObject({ 'text-size': 16 });
    expect(floorLabels({ id: 'fx:story-callout', type: 'symbol', layout: { 'text-field': '1', 'text-size': 12 } }).layout).toMatchObject({ 'text-size': 16 });
    const icon = { id: 'od:copaci-icon', type: 'symbol', layout: { 'icon-image': 'tree' } };
    expect(floorLabels(icon)).toBe(icon);
    const line = { id: 'od:strazi', type: 'line', layout: {} };
    expect(floorLabels(line)).toBe(line);
  });
  it('is applied when a label layer is added in 2D on a phone, not on a wide screen and not in 3D', () => {
    const label = { id: 'od:cartiere-nume', type: 'symbol', layout: { 'text-field': ['get', 'name'], 'text-size': 11 } };
    const phone = fakeMap(390); installLite(as(phone)); setLiteOn(true);
    as(phone).addLayer(label as never);
    expect(phone.getLayer('od:cartiere-nume')!.layout!['text-size']).toBe(16);
    const wide = fakeMap(1280); installLite(as(wide));
    as(wide).addLayer(label as never);
    expect(wide.getLayer('od:cartiere-nume')!.layout!['text-size']).toBe(11);
    setLiteOn(false);
    const full = fakeMap(390); installLite(as(full));
    as(full).addLayer(label as never);
    expect(full.getLayer('od:cartiere-nume')!.layout!['text-size']).toBe(11);
  });
});
