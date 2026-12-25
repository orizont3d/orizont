// The base labels' own opacity is what the THEME leaves on them, not the bare style's value met at the first
// style event. A model of the map (paint properties and a `styledata` event), not MapLibre itself: unverified on
// screen.
import { describe, expect, it } from 'vitest';
import { setBaseLabels } from '../core/base-labels';
import { wireBaseLabels } from './base-labels';

function fakeMap(ids: string[]) {
  const paint = new Map<string, unknown>(), on: (() => void)[] = [];
  const m = {
    getStyle: () => ({ layers: ids.map((id) => ({ id, type: 'symbol' })) }),
    getPaintProperty: (id: string, p: string) => paint.get(`${id}|${p}`),
    setPaintProperty: (id: string, p: string, v: unknown) => { paint.set(`${id}|${p}`, v); },
    on: (_e: string, fn: () => void) => { on.push(fn); },
  };
  return { m: m as never, paint, styledata: () => on.forEach((fn) => fn()), theme: (id: string, v: number) => { paint.set(`${id}|text-opacity`, v); paint.set(`${id}|icon-opacity`, v); on.forEach((fn) => fn()); } };
}

describe('the base labels follow the theme', () => {
  it('a label the theme hides stays hidden on a step without a share, and after a step that had one', () => {
    setBaseLabels(null);
    const f = fakeMap(['label_city', 'label_state', 'od:own']);
    wireBaseLabels(f.m);
    f.styledata(); // the bare style: before the theme's overrides
    f.theme('label_city', 0); f.theme('label_state', 0); // the theme hides them (themes/foaie-topo)
    expect(f.paint.get('label_city|text-opacity')).toBe(0); expect(f.paint.get('label_state|text-opacity')).toBe(0);
    f.styledata(); f.styledata();
    expect(f.paint.get('label_city|text-opacity')).toBe(0);
    setBaseLabels(0); expect(f.paint.get('label_city|text-opacity')).toBe(0);
    setBaseLabels(null); f.styledata();
    expect(f.paint.get('label_city|text-opacity')).toBe(0); expect(f.paint.get('label_city|icon-opacity')).toBe(0);
    expect(f.paint.has('od:own|text-opacity')).toBe(false);
  });
  it('a label the theme leaves takes the step\'s share and comes back whole; a later theme\'s value is taken as its own', () => {
    setBaseLabels(null);
    const f = fakeMap(['label_town']);
    wireBaseLabels(f.m);
    f.styledata();
    setBaseLabels(0.4); expect(f.paint.get('label_town|text-opacity')).toBe(0.4);
    setBaseLabels(null); expect(f.paint.get('label_town|text-opacity')).toBe(1);
    f.theme('label_town', 0.5);
    expect(f.paint.get('label_town|text-opacity')).toBe(0.5);
    setBaseLabels(0.5); expect(f.paint.get('label_town|text-opacity')).toBe(0.25);
    setBaseLabels(null); expect(f.paint.get('label_town|text-opacity')).toBe(0.5);
  });
});
