// The hectares' rise on the map (map/hectare-rise.ts), on a stand-in map: the Play preview's clock drives the
// columns, reduced motion shows the final state at once, and without the column layer the flat cells run on the
// same clock.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { resolveTheme } from '../core/config';
import { epochHectares, riseEnd, riseSchedule, setHectareRise } from '../core/hectare-rise';
import { HECTARE_RISE } from '../core/hectare-rise-look';
import { modules } from '../core/modules';
import type { Place, Theme } from '../core/types';

const motion = vi.hoisted(() => ({ still: false, broken: false }));
vi.mock('../core/motion', () => ({ prefersReducedMotion: () => motion.still }));
const times: number[] = [];
vi.mock('../three/hectare-rise-layer', () => ({
  HectareRiseLayer: class {
    readonly id = 'three:hectare-rise'; readonly type = 'custom';
    ok = true; built = true; onFail?: () => void;
    constructor() { if (motion.broken) throw new Error('no WebGL 2'); }
    setTime(s: number) { times.push(s); }
    setLook() {} setSun() {} setLift() {} setFocus() {} setShown() {} setCalm() {}
  },
}));

const SERIES = { id: 'built_ha_by_epoch', kind: 'years', label: { ro: '', en: '' }, x: [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020], values: [5200, 5500, 5900, 6200, 6300, 6450, 7100, 7900, 8600, 9100] };
const LOOK = { ...HECTARE_RISE, enabled: true, seconds: 10.5, at: 0.8, from: 1975 };

function fakeMap() {
  const layers = new Map<string, unknown>([['od:crestere', { source: 'cluj-napoca/growth' }], ['od:crestere-nou', { source: 'cluj-napoca/growth' }]]);
  const visibility = new Map<string, string>(), filters = new Map<string, unknown>();
  const m = {
    getLayer: (id: string) => layers.get(id), addLayer: (l: { id: string }) => { layers.set(l.id, l); }, removeLayer: (id: string) => { layers.delete(id); },
    getStyle: () => ({ layers: [] }), triggerRepaint: () => {},
    setLayoutProperty: (id: string, _k: string, v: string) => { visibility.set(id, v); },
    setFilter: (id: string, f: unknown) => { filters.set(id, f); },
  };
  return { m: m as unknown as MLMap, visibility, filters, layers };
}
const themeWith = (look: object): Theme => { const t = resolveTheme('noapte'); return { ...t, fx: { ...(t.fx ?? {}), hectareRise: look } } as Theme; };
const place = { id: 'cluj-napoca' } as Place;
const end = riseEnd(riseSchedule(LOOK, modules.crestere.epochs!.values, epochHectares(SERIES)), LOOK);

beforeEach(() => {
  times.length = 0; motion.still = false; motion.broken = false;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ growth: { series: [SERIES] } }) })));
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => { setHectareRise(null); vi.unstubAllGlobals(); });

describe('the hectares rising on the map', () => {
  it('follows the clip\'s clock (Play and the export alike), the flat cells stepping aside', async () => {
    const { m, visibility } = fakeMap();
    const { setHectareRise: setOnMap } = await import('./hectare-rise');
    setHectareRise(null);
    await setOnMap(m, place, themeWith(LOOK));
    setHectareRise(2.5);
    setHectareRise(7.25);
    expect(times.slice(-2)).toEqual([2.5, 7.25]);
    expect(visibility.get('od:crestere')).toBe('none');
    expect(visibility.get('od:crestere-nou')).toBe('none');
    // The look off (another day): the columns go, the flat cells come back.
    await setOnMap(m, place, themeWith({ enabled: false }));
    expect(m.getLayer('three:hectare-rise')).toBeUndefined();
    expect(visibility.get('od:crestere')).toBe('visible');
  });

  it('under reduced motion shows the final state at once, whatever the clock says', async () => {
    motion.still = true;
    const { m } = fakeMap();
    const { setHectareRise: setOnMap } = await import('./hectare-rise');
    await setOnMap(m, place, themeWith(LOOK));
    expect(times).toEqual([end]);
    setHectareRise(1);
    expect(times[times.length - 1]).toBe(end);
    expect(end).toBeGreaterThan(LOOK.at);
    expect(end).toBeLessThanOrEqual(LOOK.at + LOOK.seconds + LOOK.rise);
  });

  it('without the column layer runs the flat cells on the same clock, cut at the epoch rising', async () => {
    motion.broken = true;
    const { m, visibility, filters } = fakeMap();
    const { setHectareRise: setOnMap } = await import('./hectare-rise');
    await setOnMap(m, place, themeWith(LOOK));
    setHectareRise(0.1);
    expect(visibility.get('od:crestere')).toBe('visible');
    expect(JSON.stringify(filters.get('od:crestere'))).toContain('["<=",["get","epoch"],1975]');
    setHectareRise(end);
    expect(JSON.stringify(filters.get('od:crestere'))).toContain('["<=",["get","epoch"],2020]');
  });
});
