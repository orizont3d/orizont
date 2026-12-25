import { describe, expect, it } from 'vitest';
import { BLOOM, birthOf, bloomGains, bloomPalette, bloomProgress, bloomShape, bloomTiming, climaxOf, climaxWarp, dotReach, dotTerms, jitteredBirth, lifeOf, parseColour, seriesPace, treeVariety } from './tree-bloom';
import { bloomSeriesOf, idAt } from './tree-order';
import { stockCursor } from './stock';

// The trees bloom in the order they were mapped.
const ids = [100, 200, 400, 800, 1600];
// Trees on 1 January (Cluj's shape: a +1,229 year, a small drop, the +2,250 climax).
const values = [0, 40, 60, 1289, 1270, 1500, 2100, 2600, 4850, 5541];

describe('the bloom of the mapped trees', () => {
  it('ranks a tree along the id quantiles, the inverse of idAt', () => {
    expect(birthOf(100, ids)).toBe(0);
    expect(birthOf(1600, ids)).toBe(1);
    expect(birthOf(400, ids)).toBe(0.5);
    for (const k of [0.1, 0.33, 0.5, 0.71, 0.9]) expect(birthOf(idAt(k, ids), ids)).toBeCloseTo(k, 9);
    expect(birthOf(50, ids)).toBe(0);
    expect(birthOf(5000, ids)).toBe(1);
  });
  it('at k = 0 no tree is visible: no light, no dot', () => {
    for (const b of [0, 0.3, 1]) {
      const s = bloomShape(lifeOf(0, b));
      expect(s.glow).toBe(0); expect(s.ring).toBe(0); expect(s.leaves).toBe(0);
    }
    expect(dotReach(0, ids)).toBeLessThan(ids[0]);
  });
  it('at k = 1 every tree is in its final state: the map\'s own dot, nothing of the bloom left', () => {
    for (const b of [0, 0.5, 0.999, 1]) {
      const life = lifeOf(1, b);
      expect(life).toBe(1);
      const s = bloomShape(life);
      expect(s.glow).toBe(0); expect(s.ring).toBe(0); expect(s.leaves).toBe(0); expect(s.radius).toBeCloseTo(1, 9);
    }
    expect(dotReach(1, ids)).toBe(Infinity);
  });
  it('lives through bud, leaves and ring, then settles, with no jump', () => {
    let prev = bloomShape(0);
    let peak = 0;
    for (let i = 1; i <= 1000; i++) {
      const s = bloomShape(i / 1000);
      for (const key of ['bud', 'radius', 'leaves', 'ring', 'glow', 'ringRadius'] as const) expect(Math.abs(s[key] - prev[key])).toBeLessThan(0.05);
      peak = Math.max(peak, s.radius);
      prev = s;
    }
    // About three times the dot at the peak.
    expect(peak).toBeGreaterThanOrEqual(2.7); expect(peak).toBeLessThanOrEqual(3.3);
    expect(bloomShape(0.1).leaves).toBe(0);
    expect(bloomShape(0.1).bud).toBeGreaterThan(0);
    expect(bloomShape(BLOOM.open).leaves).toBeCloseTo(1, 9);
    expect(bloomShape(0.8).ring).toBe(0);
  });
  it('a tree\'s dot comes in under the peak of its leaves', () => {
    const b = 0.5, k = b * (1 - BLOOM.span) + BLOOM.open * BLOOM.span;
    expect(lifeOf(k, b)).toBeCloseTo(BLOOM.open, 9);
    expect(dotReach(k, ids)).toBeCloseTo(idAt(b, ids), 6);
  });
  it('finds the climax in the series: the largest rise, not the drop', () => {
    const c = climaxOf(values)!;
    expect(c[0]).toBeCloseTo(2600 / 5541, 9);
    expect(c[1]).toBeCloseTo(4850 / 5541, 9);
    expect(climaxOf([0, 0])).toBeNull();
    expect(climaxOf([])).toBeNull();
  });
  it('the climax warp is monotonic, ends at 1, and is about twice as slow through the climax', () => {
    const c = climaxOf(values)!;
    const warp = climaxWarp(c, 2);
    expect(warp(0)).toBe(0); expect(warp(1)).toBe(1); expect(warp(-1)).toBe(0); expect(warp(2)).toBe(1);
    let prev = 0;
    for (let i = 1; i <= 2000; i++) { const k = warp(i / 2000); expect(k).toBeGreaterThanOrEqual(prev); prev = k; }
    const mid = (c[0] + c[1]) / 2;
    const rate = (k: number) => { let t = 0.5, lo = 0, hi = 1; for (let i = 0; i < 60; i++) { t = (lo + hi) / 2; if (warp(t) < k) lo = t; else hi = t; } return (warp(t + 1e-3) - warp(t - 1e-3)) / 2e-3; };
    expect(rate(0.1) / rate(mid)).toBeCloseTo(2, 1);
    expect(climaxWarp(null)(0.4)).toBe(0.4);
  });
  it('the progress is a function of the step\'s seconds alone, with its lead, and ends at 1', () => {
    const look = { seconds: 11, ids, climax: 2, lead: 0.3 };
    expect(bloomProgress(0, look, values)).toBeGreaterThan(0);
    expect(bloomProgress(11, look, values)).toBe(1);
    expect(bloomProgress(5, look, values)).toBe(bloomProgress(5, look, values));
    expect(bloomProgress(5.5, { seconds: 11, ids })).toBeCloseTo(0.5, 9);
  });
  it('dims the trees that bloom together nearby, not the lone ones', () => {
    const g = bloomGains([0, 1, 2, 500], [0, 0, 0, 0], [0.1, 0.1, 0.12, 0.1], 10);
    expect(g[3]).toBe(1);
    expect(g[0]).toBeLessThan(1);
    expect(bloomGains([0, 1], [0, 0], [0.1, 0.9], 10)[0]).toBe(1);
  });
  it('sizes the dot as the map does (copaci radius stops)', () => {
    expect(dotTerms(10)).toEqual([0.9, 0]);
    expect(dotTerms(14)[0]).toBeCloseTo(1.6, 9);
    expect(dotTerms(17)).toEqual([0, 2.2]);
    const [a, b] = dotTerms(15.5);
    expect(a + b * 1).toBeGreaterThan(1.6); expect(a + b * 1).toBeLessThan(2.2);
  });
  it('no two trees alike: each its own size, turn, 3 to 5 leaves and birth jitter, fixed by its id', () => {
    const counts = new Set<number>(), sizes: number[] = [], jitters: number[] = [];
    // Real Cluj ids, both sides of 2^32, and their neighbours.
    for (const base of [1883218083, 9707247572, 14252049416]) for (let i = 0; i < 300; i++) {
      const v = treeVariety(base + i);
      expect(v).toEqual(treeVariety(base + i));
      expect(v.size).toBeGreaterThanOrEqual(0.8); expect(v.size).toBeLessThanOrEqual(1.2);
      expect(v.turn).toBeGreaterThanOrEqual(0); expect(v.turn).toBeLessThan(2 * Math.PI);
      expect(Math.abs(v.jitter)).toBeLessThanOrEqual(0.01);
      expect([3, 4, 5]).toContain(v.leaves);
      counts.add(v.leaves); sizes.push(v.size); jitters.push(v.jitter);
    }
    expect([...counts].sort()).toEqual([3, 4, 5]);
    // Spread over their ranges, not bunched: neighbours in id differ.
    expect(Math.min(...sizes)).toBeLessThan(0.85); expect(Math.max(...sizes)).toBeGreaterThan(1.15);
    expect(Math.min(...jitters)).toBeLessThan(-0.008); expect(Math.max(...jitters)).toBeGreaterThan(0.008);
    expect(treeVariety(9707247572).size).not.toBe(treeVariety(9707247573).size);
  });
  it('with the jitter and any size, still nothing at k = 0 and every tree settled on the dot at k = 1', () => {
    for (const node of [1883218083, 9707247572, 14252049416]) for (const rank of [0, 0.004, 0.5, 0.996, 1]) {
      const b = jitteredBirth(rank, node), size = treeVariety(node).size;
      expect(b).toBeGreaterThanOrEqual(0); expect(b).toBeLessThanOrEqual(1);
      expect(bloomShape(lifeOf(0, b), size).glow).toBe(0);
      const end = bloomShape(lifeOf(1, b), size);
      expect(end.glow).toBe(0); expect(end.radius).toBeCloseTo(1, 9); expect(end.leaves).toBe(0);
    }
    // The peak about three times the dot, give or take the tree's 20 %.
    let peak = 0;
    for (let i = 0; i <= 1000; i++) peak = Math.max(peak, bloomShape(i / 1000, 1.2).radius);
    expect(peak).toBeGreaterThan(3.3); expect(peak).toBeLessThanOrEqual(3.6);
  });
  it('the leaves hold open, then fold back together as they settle', () => {
    expect(BLOOM.foldFrom - BLOOM.open).toBeGreaterThanOrEqual(Math.max(BLOOM.bud, BLOOM.open - BLOOM.bud) - 1e-9);
    expect(bloomShape(BLOOM.open).spread).toBeCloseTo(1, 9);
    expect(bloomShape(BLOOM.foldFrom).spread).toBeCloseTo(1, 9);
    expect(bloomShape(0.95).spread).toBeLessThan(bloomShape(0.9).spread);
    expect(bloomShape(1).spread).toBe(0);
  });
  it('takes its colours from the theme\'s tree dot: the bud darker, the leaves its hue toward white, settling exactly on it', () => {
    // modules/copaci: the dark themes' dot and the light ones'.
    for (const dot of ['#e9fff0', '#1f7a3a']) {
      const p = bloomPalette(dot)!, c = parseColour(dot)!, bud = parseColour(p.bud)!, leaf = parseColour(p.leaf)!;
      expect(p.core).toBe(dot);
      bud.forEach((v, i) => expect(v).toBeCloseTo(c[i] * 0.75, 2));
      // A spring green: green the strongest channel, nothing pink (red never above green).
      expect(leaf[1]).toBeGreaterThan(leaf[0]); expect(leaf[1]).toBeGreaterThan(leaf[2]);
      expect(Math.min(...leaf)).toBeGreaterThan(0.3);
      const ring = parseColour(p.ring)!;
      expect(ring[1]).toBe(Math.max(...ring));
    }
    // Another theme's trees, their own colour.
    const blue = parseColour(bloomPalette('rgb(40, 90, 230)')!.leaf)!;
    expect(blue[2]).toBeGreaterThan(blue[1]);
    expect(bloomPalette('#abc')!.core).toBe('#aabbcc');
    expect(bloomPalette(['get', 'c'] as never)).toBeNull();
  });
});

const cluj = { x: [2012, 2013, 2016, 2017, 2022, 2023, 2024, 2025, 2026], values: [0, 38, 57, 1286, 1386, 3636, 4952, 5450, 5541] };
const read = { count: 5881, extracted: '2026-10-28T09:00:00Z', series: [{ id: 'mapped_by_year', ...cluj }] };

describe('the bloom on the pace of the yearly series', () => {
  const series = bloomSeriesOf(read)!;
  const pace = seriesPace(series)!;
  /** The trees reached per unit of the sweep's time between two moments (years). */
  const rate = (y0: number, y1: number) => {
    const u = (y: number) => (y - 2012) / (series.now!.year - 2012);
    return (pace.rank(u(y1)) - pace.rank(u(y0))) / (u(y1) - u(y0));
  };
  it('reads the extract\'s count and the day it was read as the moment the sweep ends', () => {
    expect(series.now!.count).toBe(5881);
    expect(series.now!.year).toBeGreaterThan(2026.8); expect(series.now!.year).toBeLessThan(2026.85);
    expect(bloomSeriesOf({ series: [] })).toBeNull();
    expect(bloomSeriesOf(undefined)).toBeNull();
  });
  it('runs the years at an even speed: the share reached at a moment is the count then over today\'s', () => {
    expect(pace.rank(0)).toBe(0);
    expect(pace.rank(1)).toBe(1);
    expect(pace.year(0)).toBe(2012); expect(pace.year(1)).toBeCloseTo(series.now!.year, 9);
    const u2023 = (2023 - 2012) / (series.now!.year - 2012);
    expect(pace.rank(u2023)).toBeCloseTo(3636 / 5881, 9);
  });
  it('is monotonic, and its inverse gives back the moment a share is reached', () => {
    let prev = -1;
    for (let i = 0; i <= 1000; i++) { const r = pace.rank(i / 1000); expect(r).toBeGreaterThanOrEqual(prev); prev = r; }
    for (const r of [0.01, 0.1, 0.3, 0.5, 0.75, 0.95, 0.99]) expect(pace.rank(pace.at(r))).toBeCloseTo(r, 9);
    let last = -1;
    for (let i = 0; i <= 1000; i++) { const u = pace.at(i / 1000); expect(u).toBeGreaterThanOrEqual(last); last = u; }
  });
  it('leafs fast through the 2016 and 2022 waves, slowly through the quiet 2017-2021', () => {
    const quiet = rate(2017, 2022), w2016 = rate(2016, 2017), w2022 = rate(2022, 2023);
    expect(w2016).toBeGreaterThan(10 * quiet);
    expect(w2022).toBeGreaterThan(20 * quiet);
    expect(w2022).toBeGreaterThan(w2016);
    // The first trees, 2012-2013, then the trickle to 2016.
    expect(rate(2012, 2013)).toBeGreaterThan(rate(2013, 2016));
  });
  it('a year that lost trees adds none (the running highest), and a series too short is no pace', () => {
    const p = seriesPace({ x: [2016, 2017, 2018, 2019], values: [0, 1289, 1270, 1500] })!;
    let prev = -1;
    for (let i = 0; i <= 300; i++) { const r = p.rank(i / 300); expect(r).toBeGreaterThanOrEqual(prev); prev = r; }
    expect(p.rank(0.5)).toBeCloseTo(1289 / 1500, 9);
    expect(seriesPace({ x: [2026], values: [5541] })).toBeNull();
    expect(seriesPace({ x: [2025, 2026], values: [0, 0] })).toBeNull();
  });
  it('bloomTiming: each tree lives the same time on the step\'s clock, born when the series reaches its rank; the chart grows to the same year', () => {
    const look = { seconds: 17, ids, pace: 'series' as const };
    for (const s of [0, 3, 8.5, 12, 16.9]) {
      const t = bloomTiming(s, look, series);
      expect(t.clock).toBeCloseTo(s / 17, 9);
      // The chart's cursor is the year the clock has reached (within the counted years).
      const y = pace.year(t.clock);
      if (y <= 2026) {
        const cursor = stockCursor(t.share, cluj.values);
        const i = Math.floor(cursor);
        expect(cluj.x[i]).toBeLessThanOrEqual(Math.ceil(y));
      }
    }
    expect(bloomTiming(17, look, series)).toMatchObject({ clock: 1, reach: 1, share: 1 });
    // From the series' last 1 January on, the chart is whole while the last trees still come in.
    const tail = bloomTiming(17 * 0.97, look, series);
    expect(tail.share).toBe(1); expect(tail.reach).toBeLessThan(1);
    // Births follow the pace: the tree at the 2016 wave's middle is born in 2016.
    const mid = (57 + 1286) / 2 / 5881;
    expect(pace.year(bloomTiming(0, look, series).birth(mid))).toBeCloseTo(2016.5, 6);
    // Without the series: the even pace, the clock is the progress.
    expect(bloomTiming(8.5, { seconds: 17, ids }, null).clock).toBeCloseTo(0.5, 9);
  });
});
