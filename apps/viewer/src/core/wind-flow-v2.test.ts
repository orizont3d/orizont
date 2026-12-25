// Version 2 of fx.windFlow (core/wind-flow-particles.ts, wind-flow-view.ts, wind-flow-tint.ts): the whole view is
// covered, the density per screen area holds across zooms and tilt, positions and tints are deterministic, the tint
// is picked up at an emitter and fades with the metres walked, calm and still keep the particles, the inks and the
// tints keep their contrast, the cap holds, and the version 1 parameters still work. No browser, no network.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deepMerge } from './fx';
import { family } from './fx/families/windFlow';
import { WIND_FLOW, WIND_FLOW_MAX, dominantOf, metersPerPixel, resolveLook, seriesHours, windTintNote, type WindFlowLook, type WindHour } from './wind-flow';
import { ARROW_SPACING, arrowsAt, frameOf, particlesAt, setupOf, smoothReplay, spacingOf, strokeProfile, type FlowSetup, type Particle } from './wind-flow-particles';
import { BACKDROPS, MANGA, TINT_FAMILIES, TINT_STROKES, buildTintField, carryFade, contrast, emitterNumbers, pickUp, sampleTint, tintColor, tintStrokes, type LocalEmitter } from './wind-flow-tint';
import { MAP_FOV, groundAt, screenOf, seededRows, type FlowView } from './wind-flow-view';

const view = (o: Partial<FlowView> & { zoom?: number } = {}): FlowView => {
  const width = o.width ?? 1080, height = o.height ?? 1350;
  return { width, height, cx: o.cx ?? width / 2, cy: o.cy ?? height / 2, pitch: o.pitch ?? 0, bearing: o.bearing ?? 0, fov: o.fov ?? MAP_FOV, mpp: o.mpp ?? metersPerPixel(46.77, o.zoom ?? 11.7), ox: o.ox ?? 0, oy: o.oy ?? 0 };
};
const steady = (kmh: number, from: number, n = 40): WindHour[] => Array.from({ length: n }, () => ({ kmh, from }));
// A season-like series: the direction swings around the northwest, a few calm and missing hours.
const season: WindHour[] = Array.from({ length: 13 * 30 }, (_, i) => (i % 17 === 0 ? { kmh: null, from: null } : { kmh: 4 + ((i * 7) % 13), from: (300 + ((i * 37) % 90) - 45 + 360) % 360 }));
const look = (o: Partial<WindFlowLook> = {}): WindFlowLook => ({ ...WIND_FLOW, enabled: true, ...o });
const setup = (o: Partial<WindFlowLook> = {}, hours = season, extra: Parameters<typeof setupOf>[3] = {}): FlowSetup => setupOf(look(o), hours, dominantOf(hours, 2), extra);

interface Got { sx: number; sy: number; x: number; y: number; tx: number; ty: number; tint: number; rgb: number[]; a0: number; hw: number[]; lengthPx: number; side: number; dot: number; dashes: number; dir: [number, number] | null; level: number; extra: boolean }
function collect(s: FlowSetup, v: FlowView, t: number, arrows = false): Got[] {
  const out: Got[] = [];
  const sink = (p: Particle) => {
    const last = p.n - 1, lx = p.x[0] - p.x[last], ly = p.y[0] - p.y[last], l = Math.hypot(lx, ly);
    let len = 0;
    for (let q = 1; q < p.n; q++) len += Math.hypot(p.x[q] - p.x[q - 1], p.y[q] - p.y[q - 1]);
    out.push({ sx: p.sx, sy: p.sy, x: p.x[0], y: p.y[0], tx: p.x[last], ty: p.y[last], tint: p.tint, rgb: [p.r, p.g, p.b], a0: Math.max(...p.a), hw: [...p.hw], lengthPx: len / (v.mpp * p.scale), side: p.side, dot: p.dot, dashes: p.dashes, dir: l > 1e-6 ? [lx / l, ly / l] : null, level: p.level, extra: p.extra });
  };
  if (arrows) arrowsAt(s, v, sink); else particlesAt(s, v, t, sink);
  return out;
}

/** The share of the mean each cell of a coarse screen grid holds (over the seeded rows). */
function cellShares(got: Got[], v: FlowView, cols = 6, rows = 6): number[] {
  const [top, bottom] = seededRows(v), counts = new Array<number>(cols * rows).fill(0);
  let inside = 0;
  for (const g of got) {
    if (g.sx < 0 || g.sx >= v.width || g.sy < top || g.sy >= bottom) continue;
    counts[Math.min(rows - 1, Math.floor(((g.sy - top) / (bottom - top)) * rows)) * cols + Math.min(cols - 1, Math.floor((g.sx / v.width) * cols))]++; inside++;
  }
  return counts.map((c) => c / (inside / (cols * rows)));
}
const onScreen = (got: Got[], v: FlowView) => got.filter((g) => g.sx >= 0 && g.sx < v.width && g.sy >= seededRows(v)[0] && g.sy < v.height).length;

const FOOTPRINTS: [string, FlowView][] = [
  ['4:5 flat, zoom 11.7', view({ zoom: 11.7 })],
  ['16:9 2560x1440, zoom 15.4, pitch 58, bearing -20', view({ width: 2560, height: 1440, zoom: 15.4, pitch: 58, bearing: -20 })],
  ['9:16 1080x1920, zoom 13.4, pitch 50, bearing 250', view({ width: 1080, height: 1920, zoom: 13.4, pitch: 50, bearing: 250 })],
  ['flat far out, zoom 9.2, bearing 135', view({ width: 1920, height: 1080, zoom: 9.2, bearing: 135 })],
  ['street level, zoom 17, pitch 60, padded and moved', view({ width: 1920, height: 1080, zoom: 17, pitch: 60, bearing: 33, cx: 700, cy: 600, ox: 4200, oy: -3100 })],
  ['steep, zoom 12, pitch 75 (the far limit cuts the top)', view({ width: 1280, height: 720, zoom: 12, pitch: 75, bearing: 190 })],
];

describe('the camera model', () => {
  it('goes from the screen to the ground and back at every footprint', () => {
    const g = [0, 0], s = [0, 0];
    for (const [name, v] of FOOTPRINTS) for (const [px, py] of [[0, v.height], [v.width, v.height], [v.width / 2, v.height / 2], [v.width * 0.3, seededRows(v)[0] + 1]]) {
      expect(groundAt(v, px, py, g), name).toBe(true);
      expect(screenOf(v, g[0], g[1], s), name).toBeGreaterThan(0);
      expect(s[0], name).toBeCloseTo(px, 4); expect(s[1], name).toBeCloseTo(py, 4);
    }
  });
  it('puts the center under the center, and north up at bearing 0', () => {
    const v = view({ ox: 500, oy: -200, pitch: 40 }), g = [0, 0];
    groundAt(v, v.cx, v.cy, g);
    expect(g[0]).toBeCloseTo(500, 6); expect(g[1]).toBeCloseTo(-200, 6);
    groundAt(v, v.cx, v.cy - 100, g);
    expect(g[0]).toBeCloseTo(500, 6); expect(g[1]).toBeGreaterThan(-200);
    const east = view({ bearing: 90 });
    groundAt(east, east.cx, east.cy - 100, g);
    expect(g[0]).toBeGreaterThan(0); expect(g[1]).toBeCloseTo(0, 6);
  });
});

describe('coverage: the whole view, at a constant density per screen area', () => {
  it('fills every cell of a 6 x 6 screen grid at every footprint', () => {
    for (const [name, v] of FOOTPRINTS) {
      const s = setup(), got = collect(s, v, 3.3), shares = cellShares(got, v);
      const sp = spacingOf(s, v), expected = (v.width * (seededRows(v)[1] - seededRows(v)[0])) / (sp * sp);
      console.log(`coverage  ${name}: ${got.length} particles, ${onScreen(got, v)} on screen (expected ${expected.toFixed(0)}), spacing ${sp.toFixed(1)} px, cells ${Math.min(...shares).toFixed(2)}..${Math.max(...shares).toFixed(2)} of the mean`);
      expect(Math.min(...shares), name).toBeGreaterThan(0.6);
      expect(Math.max(...shares), name).toBeLessThan(1.45);
      expect(onScreen(got, v) / expected, name).toBeGreaterThan(0.8);
      expect(onScreen(got, v) / expected, name).toBeLessThan(1.2);
    }
  });
  it('holds the density while the map zooms, pans and turns (no box, no edge)', () => {
    const counts: number[] = [];
    for (let z = 9; z <= 17; z += 0.37) {
      const v = view({ zoom: z, ox: z * 811, oy: -z * 433, bearing: z * 40 }), got = collect(setup(), v, 1.7);
      counts.push(onScreen(got, v));
      expect(Math.min(...cellShares(got, v)), `zoom ${z}`).toBeGreaterThan(0.6);
    }
    console.log(`density   zoom 9..17 in steps of 0.37: ${Math.min(...counts)}..${Math.max(...counts)} particles on a 1080 x 1350 screen`);
    expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(1.2);
  });
  it('stays covered at every moment of the replay, far from the start', () => {
    const v = FOOTPRINTS[1][1];
    for (const t of [0, 0.4, 7.9, 61.3, 600]) expect(Math.min(...cellShares(collect(setup(), v, t), v)), `t ${t}`).toBeGreaterThan(0.6);
  });
});

describe('determinism', () => {
  it('gives the same positions and tints for the same time, whatever was asked before', () => {
    const emit: LocalEmitter = { color: TINT_FAMILIES.wood.line, strength: 1, reach: 250, carry: 750, ambient: false, points: [], lines: [], polygons: [[[[-3000, -500], [-1500, -500], [-1500, 900], [-3000, 900]]]] };
    const v = FOOTPRINTS[0][1], make = () => setup({}, season, { tint: buildTintField([emit]) });
    const a = collect(make(), v, 5.25);
    const s2 = make(); collect(s2, v, 9.1); collect(s2, FOOTPRINTS[2][1], 0.3);
    const b = collect(s2, v, 5.25);
    expect(b).toEqual(a);
    expect(a.some((g) => g.tint > 0.5)).toBe(true);
    expect(collect(make(), v, 5.26)).not.toEqual(a);
    expect(collect(setup({ seed: 20 }, season, { tint: buildTintField([emit]) }), v, 5.25)).not.toEqual(a);
  });
  it('uses no wall clock and no random number', () => {
    for (const f of ['wind-flow-particles.ts', 'wind-flow-view.ts', 'wind-flow-tint.ts', '../three/wind-flow-layer.ts'])
      expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
  });
  it('moves a particle only by the wind: in a steady wind every trail is straight and they are all parallel', () => {
    for (const style of ['comet', 'manga'] as const) {
      const got = collect(setup({ style, mode: 'season', smooth: 0 }, steady(12, 270)), view(), 4.2).filter((g) => g.dir);
      expect(got.length).toBeGreaterThan(200);
      for (const g of got) { expect(g.dir![0]).toBeCloseTo(1, 5); expect(g.dir![1]).toBeCloseTo(0, 5); }
    }
  });
  it('keeps the drawn swirl off by default', () => { expect(WIND_FLOW.drawnTurbulence).toBe(0); });
});

describe('the tint: picked up at an emitter, carried, fading with the metres walked', () => {
  const R = 250, C = 750;
  const emit: LocalEmitter = { color: TINT_FAMILIES.wood.line, strength: 1, reach: R, carry: C, ambient: false, points: [[0, 0]], lines: [], polygons: [] };
  // A steady west wind: everything moves east. Slow enough that a particle's life covers the carry.
  const s = setup({ mode: 'season', smooth: 0, life: 6 }, steady(10, 270), { tint: buildTintField([emit]) });
  const v = view({ zoom: 13 });
  const got = [0.5, 2.1, 3.7, 5.3, 6.9, 8.5].flatMap((t) => collect(s, v, t));
  it('is full at the source, zero upwind, zero beside it and zero past the carry', () => {
    expect(Math.max(...got.filter((g) => Math.hypot(g.x, g.y) < R * 0.4).map((g) => g.tint))).toBeGreaterThan(0.95);
    for (const g of got) {
      if (g.x < -R * 1.2) expect(g.tint).toBe(0);
      if (Math.abs(g.y) > R * 1.2) expect(g.tint).toBe(0);
      if (g.x > C + R * 1.2) expect(g.tint).toBe(0);
    }
    expect(got.filter((g) => g.x > C + R * 1.2).length).toBeGreaterThan(50);
  });
  it('fades downwind, bin by bin', () => {
    const bins = [0, 1, 2, 3, 4].map((k) => Math.max(0, ...got.filter((g) => Math.abs(g.y) < R * 0.4 && g.x >= k * 200 && g.x < (k + 1) * 200).map((g) => g.tint)));
    console.log(`tint      strongest tint per 200 m downwind of a point (reach ${R} m, carry ${C} m): ${bins.map((b) => b.toFixed(2)).join('  ')}`);
    for (let k = 1; k < bins.length; k++) expect(bins[k]).toBeLessThanOrEqual(bins[k - 1] + 1e-6);
    expect(bins[0]).toBeGreaterThan(0.9); expect(bins[2]).toBeGreaterThan(0.05); expect(bins[2]).toBeLessThan(0.9); expect(bins[4]).toBeLessThan(0.1);
  });
  it('colors a comet toward the emitter and leaves the untinted ones neutral ink', () => {
    const ink = s.ink, tinted = got.find((g) => g.tint > 0.95)!, plain = got.find((g) => g.tint === 0)!;
    expect(plain.rgb).toEqual([...ink]);
    const want = [0, 0x7a / 255, 0x59 / 255];
    for (let c = 0; c < 3; c++) expect(Math.abs(tinted.rgb[c] - want[c])).toBeLessThan(0.02);
  });
  it('seeds the particles that carry a tint closer, only while they carry it, and not at the lower tiers', () => {
    const extra = got.filter((g) => g.extra), field = got.filter((g) => !g.extra);
    expect(extra.length).toBeGreaterThan(0);
    for (const g of extra) expect(g.tint).toBeGreaterThanOrEqual(0.03);
    const tintedField = field.filter((g) => g.tint >= 0.03).length;
    console.log(`tint      of ${got.length} particles in 6 frames: ${tintedField} of the field carry the tint, ${extra.length} more are seeded for it (tintDensity ${s.look.tintDensity})`);
    expect(extra.length / tintedField).toBeGreaterThan(3); expect(extra.length / tintedField).toBeLessThan(2.5 * 2.5 * 1.4);
    // the fainter the tint, the fainter the particle: it leaves with its color
    const faint = extra.filter((g) => g.tint < 0.2), strong = extra.filter((g) => g.tint > 0.8);
    expect(Math.max(...faint.map((g) => g.a0))).toBeLessThan(Math.max(...strong.map((g) => g.a0)) * 0.35);
    const off = setup({ mode: 'season', smooth: 0, life: 6, tintDensity: 1 }, steady(10, 270), { tint: buildTintField([emit]) });
    expect(collect(off, v, 2.1).some((g) => g.extra)).toBe(false);
    const light = setup({ mode: 'season', smooth: 0, life: 6 }, steady(10, 270), { tint: buildTintField([emit]), level: 2 });
    expect(collect(light, v, 2.1).some((g) => g.extra)).toBe(false);
    // an ambient emitter (everywhere) seeds nothing more: the field itself is tinted
    const air = setup({ mode: 'season', smooth: 0 }, steady(10, 270), { tint: buildTintField([{ ...emit, points: [], ambient: true, strength: 0.6 }]) }), a = collect(air, v, 2.1);
    expect(a.some((g) => g.extra)).toBe(false); for (const g of a) expect(g.tint).toBeCloseTo(0.6, 6);
  });
  it('has pure pick-up and fade functions', () => {
    expect(pickUp(0, 100)).toBe(1); expect(pickUp(50, 100)).toBe(1); expect(pickUp(100, 100)).toBe(0); expect(pickUp(75, 100)).toBeCloseTo(0.5, 6);
    expect(carryFade(0, 750)).toBe(1); expect(carryFade(750, 750)).toBe(0); expect(carryFade(2000, 750)).toBe(0);
    for (let l = 0; l < 750; l += 50) expect(carryFade(l + 50, 750)).toBeLessThan(carryFade(l, 750));
  });
  it('builds fields from points, lines and polygons (holes stay out) and from an ambient emitter', () => {
    const base = { color: '#007A59', strength: 0.8, reach: 100, carry: 300, ambient: false, points: [], lines: [], polygons: [] } as LocalEmitter;
    const line = buildTintField([{ ...base, lines: [[[0, 0], [1000, 0]]] }])!.groups[0];
    expect(sampleTint(line, 500, 0)).toBeCloseTo(0.8, 2); expect(sampleTint(line, 500, 40)).toBeCloseTo(0.8, 1); expect(sampleTint(line, 500, 180)).toBe(0);
    const ring = (h: number): [number, number][] => [[-h, -h], [h, -h], [h, h], [-h, h]];
    const poly = buildTintField([{ ...base, polygons: [[ring(1000), ring(500)]] }])!.groups[0];
    expect(sampleTint(poly, 750, 0)).toBeCloseTo(0.8, 2); expect(sampleTint(poly, 0, 0)).toBe(0); expect(sampleTint(poly, 1300, 0)).toBe(0); expect(sampleTint(poly, 1040, 0)).toBeGreaterThan(0.5);
    const air = buildTintField([{ ...base, ambient: true, strength: 0.5 }])!.groups[0];
    expect(sampleTint(air, 123456, -9)).toBe(0.5);
    expect(buildTintField([])).toBeNull();
    expect(buildTintField([{ ...base, strength: 0, points: [[0, 0]] }])).toBeNull();
  });
  it('takes the sketch sizes and the colors of the smell modules, not new ones', () => {
    expect(TINT_FAMILIES.flowers).toMatchObject({ fill: '#CC79A7', line: '#A84A7F', reach: 25, carry: 125 });
    expect(TINT_FAMILIES.wood).toMatchObject({ fill: '#009E73', line: '#007A59', reach: 250, carry: 750 });
    expect(TINT_FAMILIES.waste).toMatchObject({ fill: '#D55E00', line: '#B84E00', reach: 450, carry: 1800 });
    expect(emitterNumbers({ family: 'wood' }, 'light')).toMatchObject({ color: '#007A59', reach: 250, carry: 750, strength: 1 });
    expect(emitterNumbers({ family: 'wood', carry: 2000, strength: 0.5 }, 'dark', 900)).toMatchObject({ color: '#009E73', carry: 2000, strength: 0.5 });
    expect(emitterNumbers({ family: 'flowers' }, 'light', 600).carry).toBe(600);
    expect(tintColor({ family: 'smog', color: '#123456' }, 'light')).toBe('#123456');
  });
});

describe('calm and still: the particles stay', () => {
  const emit: LocalEmitter = { color: TINT_FAMILIES.smog.line, strength: 1, reach: 250, carry: 750, ambient: false, points: [], lines: [[[-2000, 0], [2000, 0]]], polygons: [] };
  it('calm hours: the particles stand, their trails shrink to a short mark, they keep their place and some opacity', () => {
    const v = view(), windy = setup({ mode: 'season', smooth: 0 }, steady(12, 270)), calm = setup({ mode: 'season', smooth: 0 }, steady(1, 270));
    expect(frameOf(windy, v, 2).calm).toBe(0); expect(frameOf(calm, v, 2).calm).toBe(1);
    const w = collect(windy, v, 2), c = collect(calm, v, 2), c2 = collect(calm, v, 2.2);
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`calm      mean trail ${mean(w.map((g) => g.lengthPx)).toFixed(1)} px in a 12 km/h wind, ${mean(c.map((g) => g.lengthPx)).toFixed(1)} px in calm; ${w.length} and ${c.length} particles; opacity ${Math.max(...w.map((g) => g.a0)).toFixed(2)} and ${Math.max(...c.map((g) => g.a0)).toFixed(2)}`);
    expect(c.length / w.length).toBeGreaterThan(0.9);
    for (const g of c) expect(g.lengthPx).toBeCloseTo(resolveLook(look()).minLength, 3);
    expect(mean(w.map((g) => g.lengthPx))).toBeGreaterThan(5 * mean(c.map((g) => g.lengthPx)));
    expect(Math.max(...c.map((g) => g.a0))).toBeGreaterThan(0.4); expect(Math.max(...c.map((g) => g.a0))).toBeLessThan(Math.max(...w.map((g) => g.a0)));
    // nothing moved in 0.2 s: every particle still alive is where it was
    const at = new Set(c.map((g) => `${g.x.toFixed(2)},${g.y.toFixed(2)}`));
    expect(c2.filter((g) => at.has(`${g.x.toFixed(2)},${g.y.toFixed(2)}`)).length / c2.length).toBeGreaterThan(0.9);
  });
  it('a slower wind draws a shorter trail, continuously', () => {
    const v = view(), len = (kmh: number) => { const g = collect(setup({ mode: 'season', smooth: 0 }, steady(kmh, 270)), v, 2).map((x) => x.lengthPx); return g.reduce((a, b) => a + b, 0) / g.length; };
    const ls = [1, 2, 4, 8, 16].map(len);
    for (let i = 1; i < ls.length; i++) expect(ls[i]).toBeGreaterThanOrEqual(ls[i - 1]);
  });
  it('still mode: the particles hover within the drift, and the tint gathers at its source instead of travelling', () => {
    const v = view({ zoom: 14 }), s = setup({ mode: 'still' }, season, { tint: buildTintField([emit]) });
    const early = collect(s, v, 0.1), late = collect(s, v, 6);
    expect(early.length).toBeGreaterThan(300);
    expect(frameOf(s, v, 3).calm).toBe(1);
    const near = (g: Got) => Math.abs(g.y) < 100 && Math.abs(g.x) < 1500;
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    const e = mean(early.filter(near).map((g) => g.tint)), l = mean(late.filter(near).map((g) => g.tint));
    console.log(`still     mean tint on the emitter ${e.toFixed(2)} at 0.1 s, ${l.toFixed(2)} at 6 s (gathers over ${s.look.accumulate} s)`);
    expect(l).toBeGreaterThan(e * 2); expect(l).toBeGreaterThan(0.9);
    for (const g of late) if (Math.abs(g.y) > 250 * 1.25 + 20 || Math.abs(g.x) > 2000 + 250 * 1.25 + 20) expect(g.tint).toBe(0);
    for (const g of late) expect(g.lengthPx).toBeLessThanOrEqual(s.look.minLength + 1e-3);
    // the hover: a particle is never further than the drift from where it would stand
    const s0 = setup({ mode: 'still', stillDrift: 0 }), a = collect(s0, v, 2), b = collect(setup({ mode: 'still' }), v, 2);
    expect(b.length).toBe(a.length);
    for (let i = 0; i < a.length; i++) expect(Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y) / v.mpp).toBeLessThanOrEqual(3 * Math.SQRT2 + 1e-6);
    expect(collect(setup({ mode: 'still' }), v, 2)).toEqual(b);
  });
  it('the moving average only uses real hours and keeps a steady wind as it is', () => {
    const s = setup({ mode: 'season', smooth: 0 }, steady(10, 270)), sm = smoothReplay(s.replay, 0.2);
    expect(Array.from(sm.u)).toEqual(Array.from(s.replay.u)); expect(sm.cumX[sm.n]).toBeCloseTo(s.replay.cumX[s.replay.n], 9);
    const mixed = setup({ mode: 'season', smooth: 0 }, season).replay, m2 = smoothReplay(mixed, 0.05);
    expect(m2.cumX[m2.n]).toBeCloseTo(mixed.cumX[mixed.n], 6); expect(m2.cumY[m2.n]).toBeCloseTo(mixed.cumY[mixed.n], 6);
    expect(smoothReplay(mixed, 0)).toBe(mixed);
  });
});

describe('contrast of the inks and the tints', () => {
  it('keeps every line at or over 3:1 on its paper (printed)', () => {
    const rows: [string, string, string, number][] = [];
    const add = (what: string, color: string, paper: string, min: number) => { rows.push([what, color, paper, min]); };
    for (const paper of [BACKDROPS.light.paper, '#EFE7D8']) {
      add('ink (light backdrop)', BACKDROPS.light.ink, paper, 4.5);
      for (const [k, f] of Object.entries(TINT_FAMILIES)) add(`${k} line`, f.line, paper, 3);
    }
    add('ink (manga)', MANGA.ink, MANGA.paper, 4.5);
    for (const [k, f] of Object.entries(TINT_FAMILIES)) add(`${k} spot color`, f.line, MANGA.paper, 3);
    add('ink (dark backdrop)', BACKDROPS.dark.ink, BACKDROPS.dark.paper, 4.5);
    for (const [k, f] of Object.entries(TINT_FAMILIES)) add(`${k} fill`, f.fill, BACKDROPS.dark.paper, 3);
    for (const [what, color, paper, min] of rows) {
      const c = contrast(color, paper);
      console.log(`contrast  ${what.padEnd(22)} ${color} on ${paper}: ${c.toFixed(2)}:1 (needs ${min}:1)`);
      expect(c, `${what} on ${paper}`).toBeGreaterThanOrEqual(min);
    }
    // what the lighter fills would give on paper: why a line takes the darker variant
    for (const [k, f] of Object.entries(TINT_FAMILIES)) if (k !== 'smog') console.log(`contrast  ${`${k} FILL, not used`.padEnd(22)} ${f.fill} on ${BACKDROPS.light.paper}: ${contrast(f.fill, BACKDROPS.light.paper).toFixed(2)}:1`);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });
  it('each backdrop has its own tested ink, halo and tint variant', () => {
    const light = setup({ backdrop: 'light' }), dark = setup({ backdrop: 'dark' });
    expect(light.ink).not.toEqual(dark.ink); expect(light.halo).not.toEqual(dark.halo);
    expect(light.look.halo).toBeGreaterThan(0); expect(dark.look.halo).toBeGreaterThan(0);
    expect(tintColor({ family: 'flowers' }, 'light')).toBe('#A84A7F'); expect(tintColor({ family: 'flowers' }, 'dark')).toBe('#CC79A7');
    expect(setup({}, season, { ink: '#33363b' }).ink).toEqual([0x33 / 255, 0x36 / 255, 0x3b / 255]);
    expect(setup({ color: '#102030' }, season, { ink: '#33363b' }).ink).toEqual([0x10 / 255, 0x20 / 255, 0x30 / 255]);
  });
});

describe('the cap and the quality tiers', () => {
  it('never draws more than the cap, and a small cap still covers the view', () => {
    for (const [name, v] of FOOTPRINTS) {
      const s = setup({ maxParticles: 500 }), got = collect(s, v, 2.2);
      expect(got.length, name).toBeLessThanOrEqual(500);
      expect(Math.min(...cellShares(got, v, 4, 4)), name).toBeGreaterThan(0.45);
    }
    const dense = setup({ spacing: 8, maxParticles: 1e9 }), big = view({ width: 3840, height: 2160 });
    expect(dense.cap).toBe(WIND_FLOW_MAX);
    const got = collect(dense, big, 1);
    console.log(`cap       spacing 8 px asked on 3840 x 2160: ${got.length} particles drawn, cap ${WIND_FLOW_MAX}, spacing used ${spacingOf(dense, big).toFixed(1)} px`);
    expect(got.length).toBeLessThanOrEqual(WIND_FLOW_MAX);
    expect(Math.min(...cellShares(got, big))).toBeGreaterThan(0.6);
  });
  it('each tier draws fewer particles with fewer segments', () => {
    const v = view({ width: 2560, height: 1440 }), counts = [0, 1, 2, 3].map((level) => { const s = setup({}, season, { level }); return [collect(s, v, 1).length, s.segments, s.cap]; });
    console.log(`tiers     2560 x 1440, default spacing: ${counts.map(([n, k, cap], i) => `${['full', 'balanced', 'light', 'minimal'][i]} ${n} particles x ${k} segments (cap ${cap})`).join('; ')}`);
    for (let i = 1; i < 4; i++) { expect(counts[i][0]).toBeLessThan(counts[i - 1][0]); expect(counts[i][1]).toBeLessThan(counts[i - 1][1]); }
  });
});

describe('the manga style: inked speed lines', () => {
  const v = view();
  it('has no halo, near-black ink, strokes tapered at both ends', () => {
    const s = setup({ style: 'manga' });
    expect(s.look.halo).toBe(0); expect(s.look.headDot).toBe(0); expect(s.ink).toEqual([0x16 / 255, 0x16 / 255, 0x16 / 255]);
    expect(setup({ style: 'manga' }, season, { ink: '#222222' }).ink).toEqual([0x16 / 255, 0x16 / 255, 0x16 / 255]);
    expect(setup({ style: 'manga', color: '#222222' }).ink).toEqual([0x22 / 255, 0x22 / 255, 0x22 / 255]);
    expect(strokeProfile('manga', 1, 0.35)).toBe(0); expect(strokeProfile('manga', 0.35, 0.35)).toBeCloseTo(1, 6); expect(strokeProfile('manga', 0, 0.35)).toBeLessThan(0.3);
    expect(strokeProfile('manga', 0.1, 0.1)).toBeCloseTo(1, 6);
    const got = collect(setup({ style: 'manga', mode: 'season', smooth: 0 }, steady(12, 270)), v, 3);
    for (const g of got.slice(0, 50)) { const peak = Math.max(...g.hw); expect(g.hw[g.hw.length - 1]).toBe(0); expect(g.hw[0]).toBeLessThan(peak); }
  });
  it('varies the length and the weight of the strokes, never their direction, and gathers them in bundles', () => {
    const got = collect(setup({ style: 'manga', mode: 'season', smooth: 0 }, steady(12, 270)), v, 3).filter((g) => g.dir);
    const lengths = got.map((g) => g.lengthPx), weights = got.map((g) => Math.max(...g.hw));
    console.log(`manga     ${got.length} strokes; length ${Math.min(...lengths).toFixed(0)}..${Math.max(...lengths).toFixed(0)} px, half width up to ${Math.max(...weights).toFixed(2)} px`);
    expect(Math.max(...lengths) / Math.min(...lengths)).toBeGreaterThan(1.5);
    for (const g of got) { expect(g.dir![0]).toBeCloseTo(1, 5); expect(g.dir![1]).toBeCloseTo(0, 5); }
    const even = collect(setup({ style: 'manga', bundles: 0 }), v, 3), loose = collect(setup({ style: 'manga', bundles: 1 }), v, 3);
    const spread = (a: Got[]) => { const s = cellShares(a, v, 12, 12); return Math.max(...s) - Math.min(...s); };
    expect(spread(loose)).toBeGreaterThan(spread(even));
    expect(loose.length).toBeLessThan(even.length);
  });
  it('beside: shows the tint as a parallel stroke in the spot color and keeps the ink black', () => {
    const emit: LocalEmitter = { color: TINT_FAMILIES.flowers.line, strength: 1, reach: 400, carry: 900, ambient: false, points: [[0, 0]], lines: [], polygons: [] };
    const s = setup({ style: 'manga', tintMode: 'beside', mode: 'season', smooth: 0 }, steady(10, 270), { tint: buildTintField([emit]) });
    const got = collect(s, view({ zoom: 13 }), 2.5), tinted = got.filter((g) => g.tint > 0.5);
    expect(tinted.length).toBeGreaterThan(3);
    for (const g of got.filter((x) => !x.extra)) { expect(g.rgb).toEqual([...s.ink]); expect(g.side > 0).toBe(g.tint > 0.02); }
    // the second pass: strokes in the spot color itself, beside the ink ones
    const spot = got.filter((x) => x.extra);
    expect(spot.length).toBeGreaterThan(tinted.length / 2);
    for (const g of spot) { expect(g.side).toBe(0); expect(Math.abs(g.rgb[0] - 0xa8 / 255)).toBeLessThan(1e-6); }
  });
  it('draws stillness as short broken dashes and a few dots, no long lines', () => {
    for (const s of [setup({ style: 'manga', mode: 'still' }), setup({ style: 'manga', mode: 'season', smooth: 0 }, steady(0.5, 90))]) {
      const got = collect(s, v, 2.4), dots = got.filter((g) => g.dot > 0), dashes = got.filter((g) => g.dashes > 0);
      expect(dots.length + dashes.length).toBe(got.length);
      expect(dots.length).toBeGreaterThan(got.length * 0.15); expect(dots.length).toBeLessThan(got.length * 0.45);
      for (const g of got) expect(g.lengthPx).toBeLessThanOrEqual(s.look.minLength + 1e-3);
    }
  });
});

describe('the manga style: a tinted line is the color alone (tintMode)', () => {
  const emit: LocalEmitter = { color: TINT_FAMILIES.flowers.line, strength: 1, reach: 400, carry: 900, ambient: false, points: [[0, 0]], lines: [], polygons: [] };
  const hw = 1.6;
  it('replace is the default, and anything else than "beside" is replace', () => {
    expect(WIND_FLOW.tintMode).toBe('replace');
    expect(resolveLook(look({ style: 'manga' })).tintMode).toBe('replace');
    expect(resolveLook(look({ style: 'manga', tintMode: 'beside' })).tintMode).toBe('beside');
    expect(resolveLook(look({ tintMode: 'x' as never })).tintMode).toBe('replace');
    expect(family.params.some((p) => p.path === 'fx.windFlow.tintMode')).toBe(true);
  });
  it('replace: no tint = the ink alone; full tint = the color alone, on the path, at the ink\'s width', () => {
    expect(tintStrokes('replace', 0, hw)).toEqual({ ink: 1, color: 0, width: 0, shift: 0 });
    expect(tintStrokes('replace', 1, hw)).toEqual({ ink: 0, color: 1, width: 1, shift: 0 });
    // from the tint called strong on, the ink is gone
    expect(tintStrokes('replace', TINT_STROKES.full, hw)).toEqual({ ink: 0, color: 1, width: 1, shift: 0 });
    for (const bad of [NaN, -1]) expect(tintStrokes('replace', bad, hw)).toEqual({ ink: 1, color: 0, width: 0, shift: 0 });
    expect(tintStrokes('replace', 7, hw)).toEqual({ ink: 0, color: 1, width: 1, shift: 0 });
  });
  it('replace: between the two the ink only falls, the color only rises, the offset only shrinks, without a jump', () => {
    const N = 1000, at = (i: number) => ({ ...tintStrokes('replace', i / N, hw) });
    let prev = at(0), offMax = 0;
    for (let i = 1; i <= N; i++) {
      const k = at(i);
      expect(k.ink).toBeLessThanOrEqual(prev.ink); expect(k.color).toBeGreaterThanOrEqual(prev.color);
      expect(k.ink + k.color).toBeCloseTo(1, 12);
      expect(Math.abs(k.ink - prev.ink)).toBeLessThan(0.004); expect(Math.abs(k.color - prev.color)).toBeLessThan(0.004);
      if (prev.color > 0) { expect(k.shift).toBeLessThanOrEqual(prev.shift); expect(k.width).toBeGreaterThanOrEqual(prev.width); expect(Math.abs(k.shift - prev.shift)).toBeLessThan(0.03); }
      offMax = Math.max(offMax, k.shift); prev = k;
    }
    // the colored stroke never stands further from the path than the old parallel one did
    expect(offMax).toBeLessThanOrEqual(tintStrokes('beside', 1, hw).shift);
    expect(tintStrokes('replace', 0.25, hw)).toEqual(tintStrokes('replace', 0.25, hw));
  });
  it('beside: the numbers drawn before (ink whole, a stroke of 0.85 of the width, 1.5 x the tint, beside the ink)', () => {
    for (const w of [0, 0.01, 0.02]) expect(tintStrokes('beside', w, hw)).toEqual({ ink: 1, color: 0, width: 0, shift: 0 });
    for (const w of [0.021, 0.1, 0.4, 2 / 3, 0.9, 1]) {
      const k = tintStrokes('beside', w, hw);
      expect(k.ink).toBe(1); expect(k.width).toBe(0.85); expect(k.color).toBeCloseTo(Math.min(1, w * 1.5), 12); expect(k.shift).toBeCloseTo(hw * 1.85 + 1.5, 12);
    }
  });
  it('the particles carry those numbers: a strongly tinted line has no ink left, an untinted one no color', () => {
    const strokes = (mode: 'replace' | 'beside', t = 2.5) => {
      const s = setup({ style: 'manga', tintMode: mode, mode: 'season', smooth: 0 }, steady(10, 270), { tint: buildTintField([emit]) }), out: { tint: number; extra: boolean; ink: number; color: number; width: number; shift: number; rgb: number[]; spot: number[]; a: number }[] = [];
      particlesAt(s, view({ zoom: 13 }), t, (p) => out.push({ tint: p.tint, extra: p.extra, ink: p.inkShare, color: p.sideAlpha, width: p.side, shift: p.sideShift, rgb: [p.r, p.g, p.b], spot: [p.tr, p.tg, p.tb], a: Math.max(...p.a) }));
      return { s, out };
    };
    const { s, out } = strokes('replace'), field = out.filter((g) => !g.extra);
    const strong = field.filter((g) => g.tint >= TINT_STROKES.full), none = field.filter((g) => g.tint === 0), part = field.filter((g) => g.tint > 0 && g.tint < TINT_STROKES.full);
    expect(strong.length).toBeGreaterThan(3); expect(none.length).toBeGreaterThan(20);
    for (const g of strong) { expect(g.ink).toBe(0); expect(g.color).toBe(1); expect(g.width).toBe(1); expect(g.shift).toBe(0); expect(Math.abs(g.spot[0] - 0xa8 / 255)).toBeLessThan(1e-6); }
    for (const g of none) { expect(g.ink).toBe(1); expect(g.color).toBe(0); expect(g.width).toBe(0); expect(g.rgb).toEqual([...s.ink]); }
    for (const g of part) { expect(g.ink + g.color).toBeCloseTo(1, 6); expect(g.ink).toBeLessThan(1); }
    // the second pass is the color itself, whole, in both modes
    for (const g of out.filter((x) => x.extra)) { expect(g.ink).toBe(1); expect(g.width).toBe(0); expect(g.color).toBe(0); expect(g.rgb).toEqual(g.spot); }
    // the same frame twice, and the same particles (places, tints, opacities) in both modes: only the strokes differ
    expect(strokes('replace').out).toEqual(out);
    const old = strokes('beside').out;
    expect(old.map((g) => [g.tint, g.extra, g.a])).toEqual(out.map((g) => [g.tint, g.extra, g.a]));
    for (const g of old.filter((x) => !x.extra)) { expect(g.ink).toBe(1); expect(g.width > 0).toBe(g.tint > 0.02); }
    console.log(`tintMode  ${field.length} field lines: ${none.length} ink only, ${part.length} in between, ${strong.length} color only; ${out.length - field.length} of the second pass`);
  });
  it('a comet is one stroke in both modes: its color is mixed, all tint at a tint of 1', () => {
    for (const tintMode of ['replace', 'beside'] as const) {
      const s = setup({ style: 'comet', tintMode, mode: 'season', smooth: 0 }, steady(10, 270), { tint: buildTintField([emit]) });
      let full = 0;
      particlesAt(s, view({ zoom: 13 }), 2.5, (p) => {
        expect(p.side).toBe(0); expect(p.inkShare).toBe(1);
        expect(p.r).toBeCloseTo(s.ink[0] + (p.tr - s.ink[0]) * p.tint, 6);
        if (p.tint > 0.999) { full++; expect(p.r).toBeCloseTo(p.tr, 3); expect(p.g).toBeCloseTo(p.tg, 3); expect(p.b).toBeCloseTo(p.tb, 3); }
      });
      expect(full).toBeGreaterThan(0);
    }
  });
});

describe('reduced motion: static arrows over the whole view', () => {
  it('points where the dominant wind blows to, covers the view, and is tinted near an emitter only', () => {
    const emit: LocalEmitter = { color: TINT_FAMILIES.waste.line, strength: 1, reach: 450, carry: 1800, ambient: false, points: [[0, 0]], lines: [], polygons: [] };
    const hours = steady(9, 135), v = view({ width: 1920, height: 1080, zoom: 14 }), s = setupOf(look(), hours, dominantOf(hours, 2), { tint: buildTintField([emit]) });
    const got = collect(s, v, 0, true);
    expect(got.length).toBeGreaterThan(40);
    expect(got.length).toBeLessThan(onScreen(collect(s, v, 0), v) / (ARROW_SPACING * ARROW_SPACING) * 1.6);
    for (const g of got) { expect(g.dir![0]).toBeCloseTo(-Math.SQRT1_2, 5); expect(g.dir![1]).toBeCloseTo(Math.SQRT1_2, 5); }
    expect(Math.min(...cellShares(got, v, 3, 3))).toBeGreaterThan(0.4);
    expect(got.some((g) => g.tint > 0.8)).toBe(true);
    for (const g of got) { const cx = (g.x + g.tx) / 2, cy = (g.y + g.ty) / 2; if (Math.hypot(cx, cy) > 450 * 1.3) expect(g.tint).toBe(0); }
    expect(collect(s, v, 0, true)).toEqual(got);
    expect(collect(setupOf(look(), [], null), v, 0, true)).toEqual([]);
  });
});

describe('the version 1 parameters still work', () => {
  const V1_STEPS = [
    { enabled: true, mode: 'season', window: 'flowers', secondsPerDay: 0.09, startAt: 0 },
    { enabled: true, mode: 'season', window: 'spring', secondsPerDay: 0.044, trail: 0.2, radius: 9000, density: 6, preload: 'summer,autumn,winter', startAt: 21.9 },
    { enabled: true, mode: 'dominant', window: 'winter', travel: 60, trail: 1.2, radius: 9000, density: 6, drawnTurbulence: 0 },
    { enabled: true, mode: 'arrows', window: 'winter', radius: 9000 },
  ];
  it('every version 1 key is still in the look, with its type', () => {
    for (const k of ['enabled', 'mode', 'window', 'preload', 'series', 'secondsPerDay', 'startAt', 'loop', 'dayFrom', 'dayTo', 'calmKmh', 'density', 'radius', 'center', 'trail', 'travel', 'life', 'width', 'color', 'opacity', 'drawnTurbulence', 'reducedMotion', 'quality', 'height', 'seed', 'minZoom'])
      expect(k in WIND_FLOW, k).toBe(true);
    expect(WIND_FLOW.enabled).toBe(false);
    for (const p of family.params) expect(p.path.split('.')[2] in WIND_FLOW, p.path).toBe(true);
  });
  it('a version 1 step draws over the whole view without a change, and keeps the values it names', () => {
    for (const step of V1_STEPS) {
      const merged = deepMerge(WIND_FLOW, step) as WindFlowLook, s = setupOf(merged, season, dominantOf(season, 2)), v = view();
      expect(s.look.coverage).toBe('view');
      if (step.trail) expect(s.look.trail).toBe(step.trail);
      const got = collect(s, v, 2.5, step.mode === 'arrows');
      expect(got.length, JSON.stringify(step)).toBeGreaterThan(step.mode === 'arrows' ? 40 : 500);
      expect(Math.min(...cellShares(got, v, 3, 3)), JSON.stringify(step)).toBeGreaterThan(0.4);
    }
  });
  it("coverage 'box' keeps the version 1 layout: the box of `radius` around the center, `density` per km², `travel` in metres", () => {
    const s = setupOf(deepMerge(WIND_FLOW, { ...V1_STEPS[1], coverage: 'box', radius: 3000 }) as WindFlowLook, season, dominantOf(season, 2), { box: [1000, 500] });
    const v = view({ zoom: 11 }), got = collect(s, v, 2.5);
    expect(got.length).toBeGreaterThan(100); expect(got.length).toBeLessThan(6 * 36 * 1.1);
    for (const g of got) { expect(Math.abs(g.x - 1000)).toBeLessThanOrEqual(3000); expect(Math.abs(g.y - 500)).toBeLessThanOrEqual(3000); }
    const fr = frameOf(setupOf(deepMerge(WIND_FLOW, { coverage: 'box', mode: 'season', smooth: 0, travel: 30, series: [[10, 270]] }) as WindFlowLook, seriesHours([[10, 270]]), null), v, 1);
    // 10 km/h x travel 30 = 300 m per story second, as in version 1
    expect((fr.len[64] * (1000 / Math.sqrt(WIND_FLOW.density))) / fr.life).toBeCloseTo(300, 6);
  });
  it('a style or a backdrop only changes the defaults a story did not name', () => {
    expect(resolveLook(look()).width).toBe(3); expect(resolveLook(look({ width: 5 })).width).toBe(5);
    expect(resolveLook(look({ style: 'manga' })).halo).toBe(0); expect(resolveLook(look({ style: 'manga', halo: 0.3 })).halo).toBe(0.3);
    expect(resolveLook(look({ backdrop: 'dark' })).halo).toBe(0.6);
    expect(resolveLook({ ...look(), style: 'x' as never, backdrop: 'y' as never, coverage: 'z' as never, emitters: null as never })).toMatchObject({ style: 'comet', backdrop: 'light', coverage: 'view', emitters: [] });
  });
});

describe('the honesty line', () => {
  it('says what is data and what is assumed, in English and in Romanian', () => {
    expect(windTintNote('en')).toBe('Wind: hourly reanalysis at one point, replayed faster. Color shows where a smell is assumed to come from, not a measurement.');
    expect(windTintNote('ro')).toBe('Vânt: reanaliză orară într-un singur punct, redată accelerat. Culoarea arată de unde presupunem că vine un miros, nu o măsurătoare.');
  });
});
