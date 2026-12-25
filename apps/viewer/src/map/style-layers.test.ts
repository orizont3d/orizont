import { describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { freezeFades, layerFitsSource, onStyle, onStyleLoad, styleIn } from './style-layers';
import type { Theme } from '../core/types';
import crestere from '../../../../modules/crestere/index.ts';

// Just enough of MapLibre's events: once / on / off by name.
function fakeMap(loaded: boolean) {
  const subs: { name: string; fn: () => void; once: boolean }[] = [];
  const m = {
    loaded,
    isStyleLoaded: () => m.loaded,
    on: (name: string, fn: () => void) => { subs.push({ name, fn, once: false }); },
    once: (name: string, fn: () => void) => { subs.push({ name, fn, once: true }); },
    off: (name: string, fn: () => void) => { for (let i = subs.length - 1; i >= 0; i--) if (subs[i].name === name && subs[i].fn === fn) subs.splice(i, 1); },
    fire: (name: string) => { for (const s of [...subs]) if (s.name === name) { if (s.once) m.off(name, s.fn); s.fn(); } },
  };
  return m;
}

describe('onStyle', () => {
  it('runs at once when the style is in', () => {
    const m = fakeMap(true), fn = vi.fn();
    onStyle(m as unknown as MLMap, fn);
    expect(fn).toHaveBeenCalledTimes(1);
    m.fire('idle');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('waits for the next idle otherwise, once', () => {
    const m = fakeMap(false), fn = vi.fn();
    onStyle(m as unknown as MLMap, fn);
    expect(fn).not.toHaveBeenCalled();
    m.fire('idle'); m.fire('idle');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('with again, runs after every style load until undone', () => {
    const m = fakeMap(true), fn = vi.fn();
    const undo = onStyle(m as unknown as MLMap, fn, true);
    m.fire('style.load'); m.fire('style.load');
    expect(fn).toHaveBeenCalledTimes(3);
    undo();
    m.fire('style.load');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('the undo drops a wait not yet run', () => {
    const m = fakeMap(false), fn = vi.fn();
    onStyle(m as unknown as MLMap, fn)();
    m.fire('idle');
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('onStyleLoad', () => {
  it('reads the style itself, not the tiles', () => {
    expect(styleIn({ style: { _loaded: true }, isStyleLoaded: () => false } as unknown as MLMap)).toBe(true);
    expect(styleIn({ isStyleLoaded: () => false } as unknown as MLMap)).toBe(false);
    // A MapLibre without the private field: the public check, never a crash (robustness audit).
    expect(styleIn({ style: {}, isStyleLoaded: () => true } as unknown as MLMap)).toBe(true);
  });

  it('freezes the label fade only where the private field exists, and puts it back', () => {
    const layers: never[] = [];
    const m = { _fadeDuration: 300, getStyle: () => ({ layers }) } as unknown as MLMap;
    const undo = freezeFades(m);
    expect((m as unknown as { _fadeDuration: number })._fadeDuration).toBe(0);
    undo();
    expect((m as unknown as { _fadeDuration: number })._fadeDuration).toBe(300);
    const bare = { getStyle: () => ({ layers }) } as unknown as MLMap;
    const warn = console.warn; console.warn = () => {};
    freezeFades(bare)();
    console.warn = warn;
    expect('_fadeDuration' in (bare as object)).toBe(false);
  });

  it('runs at once while tiles still load', () => {
    const m = Object.assign(fakeMap(false), { style: { _loaded: true } }), fn = vi.fn();
    onStyleLoad(m as unknown as MLMap, fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('waits for the style load when the style is not in, and the undo drops the wait', () => {
    const m = Object.assign(fakeMap(false), { style: { _loaded: false } }), fn = vi.fn();
    onStyleLoad(m as unknown as MLMap, fn);
    m.fire('idle');
    expect(fn).not.toHaveBeenCalled();
    m.fire('style.load');
    expect(fn).toHaveBeenCalledTimes(1);
    const later = vi.fn();
    onStyleLoad(m as unknown as MLMap, later)();
    m.fire('style.load');
    expect(later).not.toHaveBeenCalled();
  });
});

describe('layerFitsSource: the growth draws polygons for a place\'s own cut and the epoch raster for the planet tier', () => {
  const layers = crestere.layers({ id: 't', mode: 'light', palette: { ink: '#222222', bg: '#ffffff', accent: '#cc3300' }, fonts: {} } as unknown as Theme);
  const drawn = (kind: string) => layers.filter((l) => layerFitsSource(l, { kind })).map((l) => l.id);
  it('a vector source gets the fills, a raster PMTiles source gets the raster layer only', () => {
    expect(drawn('pmtiles')).toEqual(['crestere', 'crestere-nou']);
    expect(drawn('pmtiles-raster')).toEqual(['crestere-raster']);
  });
  it('a layer whose source the place does not have is kept (the callers skip it as before)', () => {
    expect(layers.every((l) => layerFitsSource(l, undefined))).toBe(true);
  });
});
