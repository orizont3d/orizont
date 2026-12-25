// The base colors per season on the clip's clock: continuous at the steps' edges, the same frame when a step is
// entered directly, the theme's tokens complete, and on the map only paint written (no layer added, no style set).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SEASONS, TOKENS, seasonAt, seasonPaint, type SeasonPalettes } from './season-paint';
import { paintSeason } from '../map/season-paint';
import { settleTime } from './step-fx';

const theme = JSON.parse(readFileSync(resolve(__dirname, '../../../../themes/glob-iarna/theme.json'), 'utf8')) as { seasons: SeasonPalettes };
const P = theme.seasons;
const wd = (season: string, blend?: number) => ({ fx: { weatherDance: blend === undefined ? { season } : { season, blend } } });
// a plain step, then winter, spring (3 s blend), summer, autumn (blend longer than the step), a step with none
const story = { steps: [{ duration: 4 }, { duration: 5, ...wd('winter') }, { duration: 6, ...wd('spring', 3) }, { duration: 6, ...wd('summer') }, { duration: 2, ...wd('autumn', 5) }, { duration: 3 }] };
const starts = [0, 4, 9, 15, 21, 23];
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const dist = (a: Record<string, string>, b: Record<string, string>) => Math.max(...TOKENS.map((k) => Math.max(...hex(a[k]).map((v, i) => Math.abs(v - hex(b[k])[i])))));
const at = (t: number) => { const s = seasonAt(story, t); return s ? (seasonPaint(P, s.from, s.to, s.u) as Record<string, string>) : null; };

describe('the theme carries a full palette per season', () => {
  it('every token in every season, a #rrggbb color', () => {
    for (const s of SEASONS) for (const k of TOKENS) expect(P[s]?.[k], `${s}.${k}`).toMatch(/^#[0-9a-f]{6}$/i);
  });
  it('the brief: winter lake near white, summer water bluer than autumn, spring grass lighter than summer', () => {
    const lum = (c: string) => hex(c).reduce((a, v) => a + v, 0) / 3;
    expect(lum(P.winter!.lake!)).toBeGreaterThan(235);
    const blueness = (c: string) => hex(c)[2] - (hex(c)[0] + hex(c)[1]) / 2;
    expect(blueness(P.summer!.lake!)).toBeGreaterThan(blueness(P.autumn!.lake!));
    expect(lum(P.spring!.grass!)).toBeGreaterThan(lum(P.summer!.grass!));
  });
});

describe('seasonPaint, smoothstep between two palettes', () => {
  it('the ends are the palettes, the middle is between, the ease is flat at both ends', () => {
    expect(seasonPaint(P, 'winter', 'spring', 0)).toEqual(Object.fromEntries(TOKENS.map((k) => [k, P.winter![k]])));
    expect(seasonPaint(P, 'winter', 'spring', 1)).toEqual(Object.fromEntries(TOKENS.map((k) => [k, P.spring![k]])));
    const w = seasonPaint(P, 'winter', 'summer', 0.02).grass!, s = seasonPaint(P, 'winter', 'summer', 0.5).grass!;
    expect(Math.max(...hex(w).map((v, i) => Math.abs(v - hex(P.winter!.grass!)[i])))).toBeLessThanOrEqual(2);
    expect(hex(s)[1]).toBeLessThan(hex(P.winter!.grass!)[1]);
    expect(hex(s)[1]).toBeGreaterThan(hex(P.summer!.grass!)[1]);
  });
  it('a token missing in one season takes the other one, never undefined', () => {
    expect(seasonPaint({ winter: { lake: '#ffffff' }, spring: {} }, 'winter', 'spring', 0.5).lake).toBe('#ffffff');
  });
});

describe('seasonAt, on the clip clock', () => {
  it('null on steps without a season; held when the season does not change; eased from the step before', () => {
    expect(seasonAt(story, 2)).toBeNull();
    expect(seasonAt(story, 6)).toEqual({ from: 'winter', to: 'winter', u: 1 });
    expect(seasonAt(story, 10.5)).toEqual({ from: 'winter', to: 'spring', u: 0.5 });
    expect(seasonAt(story, 13)).toEqual({ from: 'winter', to: 'spring', u: 1 });
    expect(seasonAt(story, 16.25)!.u).toBeCloseTo(0.5, 9); // default blend 2.5 s
    expect(seasonAt(story, 22)!.u).toBeCloseTo(0.625, 9); // blend capped at 80 % of the step's 2 s: it settles before its end
    expect(seasonAt(story, 24)).toBeNull();
  });
  it('continuous at every edge between season steps (no jump bigger than 1/255 per channel over 1 ms)', () => {
    for (const b of starts.slice(2, 5)) expect(dist(at(b - 1e-3)!, at(b + 1e-3)!), `edge ${b}`).toBeLessThanOrEqual(1);
  });
  it('no frame jumps over the clip (60 fps): at most a few levels per channel between frames', () => {
    let prev = at(4.0001)!;
    for (let t = 4 + 1 / 60; t < 23; t += 1 / 60) { const c = at(t)!; expect(dist(prev, c), `t=${t.toFixed(3)}`).toBeLessThanOrEqual(6); prev = c; }
  });
  it('entering a step directly gives the frame Play gives: a pure function of the clip time', () => {
    for (let i = 1; i < 5; i++) {
      const tEnd = settleTime(story as never, i)!;
      expect(seasonAt(story, tEnd)).toEqual(seasonAt(JSON.parse(JSON.stringify(story)), tEnd));
      expect(seasonAt(story, tEnd)!.u).toBe(1);
      expect(at(tEnd)).toEqual(Object.fromEntries(TOKENS.map((k) => [k, P[seasonAt(story, tEnd)!.to]![k]])));
    }
    // the same t twice, in any order, the same colors (no state kept between frames)
    const a = at(17), b = (at(3), at(22), at(17));
    expect(a).toEqual(b);
  });
});

/** A map that records every call (paint kept per layer). */
function fakeMap() {
  const ids = ['background', 'park', 'landcover_wood', 'water', 'waterway', 'building', 'highway_path', 'highway_minor', 'highway_major_casing', 'highway_major_inner', 'highway_motorway_inner', 'place_city', 'od:cladiri-3d'];
  const paint = new Map<string, unknown>();
  const calls: string[] = [];
  const m = {
    getStyle: () => ({ layers: ids.map((id) => ({ id })) }),
    getLayer: (id: string) => (ids.includes(id) ? { id } : undefined),
    getPaintProperty: (id: string, p: string) => paint.get(`${id}|${p}`) ?? '#123456',
    setPaintProperty: (id: string, p: string, v: unknown) => { calls.push(`setPaintProperty ${id} ${p}`); paint.set(`${id}|${p}`, v); },
    addLayer: () => calls.push('addLayer'), removeLayer: () => calls.push('removeLayer'), setStyle: () => calls.push('setStyle'),
    addSource: () => calls.push('addSource'), removeSource: () => calls.push('removeSource'),
  };
  return { m: m as never, calls, paint };
}

describe('the map hook writes only paint, only what changed', () => {
  it('a whole clip: no addLayer / setStyle / source; a held season writes nothing; the own values back at the end', () => {
    const { m, calls, paint } = fakeMap();
    let frames = 0, perFrameMax = 0;
    for (let t = 0; t < 26; t += 1 / 30) {
      const n = paintSeason(m, seasonAt(story, t), P, 'glob-iarna'); frames++; perFrameMax = Math.max(perFrameMax, n);
    }
    expect(calls.filter((c) => !c.startsWith('setPaintProperty'))).toEqual([]);
    expect(perFrameMax).toBeLessThanOrEqual(12); // 12 targets on this map at most, one write each
    // held: winter once written, then nothing for the rest of the step
    const before = calls.length; paintSeason(m, { from: 'winter', to: 'winter', u: 1 }, P, 'glob-iarna'); paintSeason(m, { from: 'winter', to: 'winter', u: 1 }, P, 'glob-iarna');
    const held = calls.length - before; const again = calls.length; paintSeason(m, { from: 'winter', to: 'winter', u: 1 }, P, 'glob-iarna');
    expect(calls.length - again).toBe(0); expect(held).toBeGreaterThan(0);
    expect(paint.get('water|fill-color')).toEqual(['match', ['get', 'class'], 'river', P.winter!.river, P.winter!.lake]);
    expect(paint.has('place_city|text-color')).toBe(false); // labels are not the season's
    paintSeason(m, null, P, 'glob-iarna');
    expect(paint.get('background|background-color')).toBe('#123456');
    expect(paint.get('od:cladiri-3d|fill-extrusion-color')).toBe('#123456');
    expect(frames).toBeGreaterThan(700);
  });
  it('3D buildings colored by data keep their colors', () => {
    const { m, paint } = fakeMap();
    (m as unknown as { getPaintProperty: (id: string, p: string) => unknown }).getPaintProperty = (id, p) => (id === 'od:cladiri-3d' ? ['get', 'color'] : paint.get(`${id}|${p}`) ?? '#123456');
    paintSeason(m, { from: 'summer', to: 'summer', u: 1 }, P, 'glob-iarna');
    expect(paint.has('od:cladiri-3d|fill-extrusion-color')).toBe(false);
  });
});

describe('the water expression is valid MapLibre', () => {
  it('the lake and the river by class on a fill color', async () => {
    const { expression, latest } = await import('@maplibre/maplibre-gl-style-spec');
    const { targetValue } = await import('../map/season-paint');
    const v = targetValue('water', seasonPaint(P, 'autumn', 'winter', 0.3));
    const r = (expression.createPropertyExpression as unknown as (e: unknown, k: string, s: unknown) => { result: string })(v, 'paint', (latest as unknown as Record<string, Record<string, never>>)['paint_fill']['fill-color']);
    expect(r.result).toBe('success');
  });
});

// Positron draws no city grass, so the ground tones' fills (fx.groundTones, on in the theme) and the
// residential land take the season.
describe('the summer reaches the grass and the ground', () => {
  const ids = ['background', 'fx:ground-landuse', 'fx:ground-landcover', 'landuse_residential', 'park'];
  function map() {
    const paint = new Map<string, unknown>();
    const m = {
      getStyle: () => ({ layers: ids.map((id) => ({ id })) }),
      getLayer: (id: string) => (ids.includes(id) ? { id } : undefined),
      getPaintProperty: (id: string, p: string) => paint.get(`${id}|${p}`) ?? '#123456',
      setPaintProperty: (id: string, p: string, v: unknown) => { paint.set(`${id}|${p}`, v); },
    };
    return { m: m as never, paint };
  }
  it('the theme turns the ground tones on (the fills the season paints)', () => {
    expect((theme as unknown as { fx: { groundTones: { enabled: boolean } } }).fx.groundTones.enabled).toBe(true);
  });
  it('summer: the land cover green by class, the residential land the ground, the parks green', async () => {
    const { m, paint } = map();
    const { GREEN_LANDUSE } = await import('../map/season-paint');
    paintSeason(m, { from: 'summer', to: 'summer', u: 1 }, P, 'glob-iarna');
    const s = P.summer!;
    expect(paint.get('fx:ground-landcover|fill-color')).toEqual(['match', ['get', 'class'], 'wood', s.wood, ['sand', 'rock'], s.ground, s.grass]);
    expect(paint.get('fx:ground-landuse|fill-color')).toEqual(['match', ['get', 'class'], GREEN_LANDUSE, s.grass, s.ground]);
    expect(paint.get('landuse_residential|fill-color')).toBe(s.ground);
    expect(paint.get('park|fill-color')).toBe(s.grass);
    // green, not white: the grass' green channel above its red and blue
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(s.grass!.slice(i, i + 2), 16));
    expect(g).toBeGreaterThan(r); expect(g).toBeGreaterThan(b);
  });
  it('painted over by another hand (a step\'s ground tones), the held season is written again', () => {
    const { m, paint } = map();
    paintSeason(m, { from: 'summer', to: 'summer', u: 1 }, P, 'glob-iarna');
    paint.set('fx:ground-landcover|fill-color', '#d9f0f2');
    paintSeason(m, { from: 'summer', to: 'summer', u: 1 }, P, 'glob-iarna');
    expect(paint.get('fx:ground-landcover|fill-color')).not.toBe('#d9f0f2');
  });
  it('the land use and land cover expressions are valid MapLibre', async () => {
    const { expression, latest } = await import('@maplibre/maplibre-gl-style-spec');
    const { targetValue } = await import('../map/season-paint');
    for (const tok of ['landuse', 'cover'] as const) {
      const v = targetValue(tok, seasonPaint(P, 'spring', 'summer', 0.4));
      const r = (expression.createPropertyExpression as unknown as (e: unknown, k: string, s: unknown) => { result: string })(v, 'paint', (latest as unknown as Record<string, Record<string, never>>)['paint_fill']['fill-color']);
      expect(r.result).toBe('success');
    }
  });
});
