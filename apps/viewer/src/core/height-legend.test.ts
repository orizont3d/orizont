import { describe, expect, it } from 'vitest';
import { ELEVATE_EPS, FLAT_EXTRA, HEX_M_PER_SPECIES, heightPx, hexHeightM, metresPerPx } from './kit-layers';
import { RAMP_STOPS, KIT_RAMP, rampColour } from './kit-colors';
import { heightLegendLayout, stepLegendItems } from './step-legend';
import viata from '../../../../modules/viata-deschis/index';

// The legend's prism for a value is as tall as the map's hexagon for that value, at the step's zoom and pitch.
// A small interpreter for the expressions the layer uses ('+', 'max', '*', 'coalesce', 'get', 'case', '==').
type Ex = unknown;
const ev = (e: Ex, props: Record<string, unknown>): unknown => {
  if (!Array.isArray(e)) return e;
  const [op, ...a] = e as [string, ...Ex[]];
  const v = (x: Ex) => ev(x, props) as number;
  if (op === '+') return a.reduce<number>((s, x) => s + v(x), 0);
  if (op === '*') return a.reduce<number>((s, x) => s * v(x), 1);
  if (op === 'max') return Math.max(...a.map(v));
  if (op === 'get') return props[a[0] as string];
  if (op === 'coalesce') { for (const x of a) { const r = ev(x, props); if (r !== undefined && r !== null) return r; } return null; }
  if (op === 'case') return ev(a[0], props) ? ev(a[1], props) : ev(a[2], props);
  if (op === '==') return ev(a[0], props) === ev(a[1], props);
  throw new Error(`unknown ${op}`);
};
describe('the height legend', () => {
  const theme = { mode: 'light', palette: { bg: '#fff', ink: '#000' }, ui: {} } as never;
  const paint = (viata.layers(theme, undefined)[0] as { paint: Record<string, unknown> }).paint;
  it('the layer\'s height for V species is hexHeightM(V), on the raised base', () => {
    expect(paint['fill-extrusion-base']).toBe(ELEVATE_EPS);
    for (const V of [10, 25, 100, 200]) expect(ev(paint['fill-extrusion-height'], { group: 'mixed', species: V })).toBeCloseTo(hexHeightM(V));
    expect(ev(paint['fill-extrusion-height'], { group: 'few' })).toBe(ELEVATE_EPS + FLAT_EXTRA);
    expect(hexHeightM(10)).toBe(ELEVATE_EPS + HEX_M_PER_SPECIES * 10);
  });
  it('the legend row\'s prism height is the map\'s, at the step\'s zoom and pitch', () => {
    const cam = { zoom: 12.3, lat: 46.765, pitch: 56 };
    const rows = stepLegendItems({ extra: [{ label: { en: 'Height', ro: 'Înălțime' }, kind: 'height', height: { values: [10, 25, 100, 200], unit: { en: 'species', ro: 'specii' } } }] }, () => [], 'en', cam);
    const p = rows[0].prisms!;
    expect(p.map((q) => q.value)).toEqual([200, 100, 25, 10]);
    for (const q of p) expect(q.h).toBeCloseTo((ev(paint['fill-extrusion-height'], { group: 'mixed', species: q.value }) as number) / metresPerPx(cam.zoom, cam.lat) * Math.sin((56 * Math.PI) / 180));
    expect(p[0].h).toBeCloseTo(heightPx(hexHeightM(200), cam.zoom, cam.lat, cam.pitch));
    expect(rows[0].unit).toBe('species');
  });
  it('no two values closer than a row, the larger kept, the unit once', () => {
    const lay = heightLegendLayout([200, 100, 25, 10].map((v) => ({ value: v, h: hexHeightM(v) / 10.9 * 0.83 })), 1, 22);
    for (let i = 1; i < lay.kept.length; i++) expect(Math.abs(lay.kept[i].top - lay.kept[i - 1].top)).toBeGreaterThanOrEqual(22);
    expect(lay.kept[0].value).toBe(200);
    expect(lay.kept.filter((k) => k.unit)).toHaveLength(1);
    expect(heightLegendLayout([{ value: 100, h: 50 }, { value: 90, h: 46 }], 1, 22).kept.map((k) => k.value)).toEqual([100]);
  });
  it('the prism takes the ramp\'s color for its value', () => {
    expect(rampColour(RAMP_STOPS[0]).toLowerCase()).toBe(KIT_RAMP[0].toLowerCase());
    expect(rampColour(RAMP_STOPS[3] + 50).toLowerCase()).toBe(KIT_RAMP[3].toLowerCase());
  });
});
