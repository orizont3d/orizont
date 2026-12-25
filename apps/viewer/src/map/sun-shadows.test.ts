// The hourly shadows on a map (map/sun-shadows.ts): the day drawn once as one layer per hour, two of them shown at the
// clock. Their visibility is remembered so the style is touched only on a change; when the hour layers are dropped and
// drawn again (a view whose building tiles came in late: rebuildSunShadowHours) that memory must go with them, or the
// new layers, added hidden, are never shown: an export with no shadows from its first frame to its last, while Play,
// which draws the hours once, shows them.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rebuildSunShadowHours, setSunShadows, SUN_SHADOWS_LAYER, SUN_SHADOWS_SOURCE } from './sun-shadows';

const CLUJ = { id: 'cluj-napoca', center: [23.5899, 46.7697], timezone: 'Europe/Bucharest' } as never;
const CENTRE: [number, number] = [23.568, 46.769];
const LOOK = { enabled: true, opacity: 0.36, radius: 500, metresPerPx: 1.3, minAltitude: 0.5, unknownHeights: true, hourly: { stepMin: 60, feather: 0.25 }, centre: CENTRE };
const HOUR = (i: number) => `${SUN_SHADOWS_SOURCE}-h${i}`;

/** A canvas that draws nothing: the test reads the map's layers, not pixels. */
const fakeCanvas = () => {
  const ctx = new Proxy({ createRadialGradient: () => ({ addColorStop: () => {} }) } as Record<string, unknown>, { get: (t, k: string) => t[k] ?? (() => {}), set: (t, k: string, v) => { t[k] = v; return true; } });
  return { width: 0, height: 0, getContext: () => ctx };
};

type Layer = { visibility: string; opacity: number; source: string };
/** The map as the shadows use it: layers with their visibility and opacity, sources, one building beside the centre. */
function fakeMap() {
  const layers = new Map<string, Layer>(), sources = new Set<string>(), handlers = new Map<string, ((e?: unknown) => void)[]>();
  const calls = { layout: 0, paint: 0 };
  const building = { geometry: { type: 'Polygon', coordinates: [[[23.5681, 46.7691], [23.5683, 46.7691], [23.5683, 46.7693], [23.5681, 46.7693], [23.5681, 46.7691]]] }, properties: { h: 20, h_src: 'm' } };
  const m = {
    getLayer: (id: string) => (layers.has(id) ? { id, type: 'raster', source: layers.get(id)!.source } : id === 'od:cladiri-3d' ? { id, type: 'fill-extrusion', source: 'od:cladiri' } : undefined),
    addLayer: (spec: { id: string; source: string; layout?: { visibility?: string }; paint?: Record<string, unknown> }) => { layers.set(spec.id, { visibility: spec.layout?.visibility ?? 'visible', opacity: Number(spec.paint?.['raster-opacity'] ?? 1), source: spec.source }); },
    removeLayer: (id: string) => { layers.delete(id); },
    getSource: (id: string) => (sources.has(id) ? { play: () => {}, pause: () => {}, setCoordinates: () => {} } : undefined),
    addSource: (id: string) => { sources.add(id); },
    removeSource: (id: string) => { sources.delete(id); },
    setLayoutProperty: (id: string, _k: string, v: string) => { calls.layout++; const l = layers.get(id); if (l) l.visibility = v; },
    setPaintProperty: (id: string, _k: string, v: number) => { calls.paint++; const l = layers.get(id); if (l) l.opacity = v; },
    querySourceFeatures: () => [building],
    getLayersOrder: () => [...layers.keys()],
    getCenter: () => ({ lng: CENTRE[0], lat: CENTRE[1] }),
    getStyle: () => ({}),
    on: (ev: string, fn: (e?: unknown) => void) => { handlers.set(ev, [...(handlers.get(ev) ?? []), fn]); },
    once: () => {},
    triggerRepaint: () => {},
  };
  const shown = () => [...layers].filter(([id, l]) => id.startsWith(`${SUN_SHADOWS_SOURCE}-h`) && l.visibility === 'visible').map(([id, l]) => [id, l.opacity] as [string, number]);
  const hours = () => [...layers.keys()].filter((id) => id.startsWith(`${SUN_SHADOWS_SOURCE}-h`));
  return { m: m as never, layers, sources, calls, shown, hours, fire: (ev: string) => { for (const fn of handlers.get(ev) ?? []) fn(); } };
}

describe('the hourly shadows on a map: dropped and drawn again, they are shown', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('document', { createElement: fakeCanvas }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('rebuild, then the blend at the clock: the two nearest hours are visible at their shares', () => {
    const f = fakeMap();
    let clock = '2026-07-15T10:30';
    setSunShadows(f.m, CLUJ, { fx: { sunShadows: LOOK } }, () => clock);
    expect(rebuildSunShadowHours(f.m)).toBe(true);
    // The day drawn: an hour layer for every hour the Sun is up, between 04:00 and 22:00.
    expect(f.hours().length).toBeGreaterThan(10);
    const first = f.shown();
    expect(first.map(([, op]) => op)).toEqual([0.18, 0.18]);   // 10:00 and 11:00, half of the look's 0.36 each
    expect(f.sources.size).toBe(f.hours().length + 1);   // every hour its own source, plus the one drawn canvas
    expect(first.map(([id]) => id)).toEqual([HOUR(f.hours().indexOf(first[0][0])), HOUR(f.hours().indexOf(first[0][0]) + 1)]);   // two neighbours
    // The export's case: new buildings came, the hours are drawn again at the same clock. The new layers are added
    // hidden; the blend must show them again (their remembered state went with the old layers).
    expect(rebuildSunShadowHours(f.m)).toBe(true);
    expect(f.shown()).toEqual(first);
    // And again, three times in a row, as an export that settles a few frames apart.
    for (let i = 0; i < 3; i++) { rebuildSunShadowHours(f.m); expect(f.shown(), `rebuild ${i + 2}`).toEqual(first); }
    // The clock goes on (the time-lapse, under an hour a frame): the blend moves to the next pair, nothing left behind.
    clock = '2026-07-15T11:15';
    f.fire('render');
    const later = f.shown();
    expect(later.map(([, op]) => op)).toEqual([0.27, 0.09]);   // 11:00 at 0.75, 12:00 at 0.25, in steps of 0.05
    expect(later.map(([id]) => id)).not.toEqual(first.map(([id]) => id));
  });

  it('the one drawn canvas stays hidden while the hours are shown, and a blend that changes nothing touches no style', () => {
    const f = fakeMap();
    setSunShadows(f.m, CLUJ, { fx: { sunShadows: LOOK } }, () => '2026-07-15T10:30');
    rebuildSunShadowHours(f.m);
    expect(f.layers.get(SUN_SHADOWS_LAYER)?.visibility).toBe('none');
    const before = { ...f.calls };
    f.fire('render');   // the same clock: nothing to do
    expect(f.calls).toEqual(before);
  });

  it('at night no hour is shown, rebuilt or not; without hourly shadows there is nothing to rebuild', () => {
    const f = fakeMap();
    setSunShadows(f.m, CLUJ, { fx: { sunShadows: LOOK } }, () => '2026-07-15T02:00');
    expect(rebuildSunShadowHours(f.m)).toBe(true);
    expect(f.shown()).toEqual([]);
    rebuildSunShadowHours(f.m);
    expect(f.shown()).toEqual([]);
    const g = fakeMap();
    setSunShadows(g.m, CLUJ, { fx: { sunShadows: { ...LOOK, hourly: undefined } } }, () => '2026-07-15T10:30');
    expect(rebuildSunShadowHours(g.m)).toBe(false);
    expect(rebuildSunShadowHours(fakeMap().m)).toBe(false);   // a map the shadows were never set on
  });

  it('the stories that draw the day by the hour use this look: hourly, pinned', () => {
    const story = JSON.parse(readFileSync(new URL('../../../../stories/27-copaci-lipsa-cluj.json', import.meta.url), 'utf8')) as { steps: { fx?: { sunShadows?: { hourly?: { stepMin: number }; centre?: number[] } } }[] };
    const hourly = story.steps.map((s) => s.fx?.sunShadows).filter((x) => x?.hourly);
    expect(hourly.length).toBeGreaterThan(0);
    for (const h of hourly) { expect(h!.hourly!.stepMin).toBe(LOOK.hourly.stepMin); expect(h!.centre).toHaveLength(2); }
  });
});
