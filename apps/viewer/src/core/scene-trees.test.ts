import { describe, expect, it } from 'vitest';
import { SCENE_TREES, densestCluster, fromMeters, growAt, inPolygon, keepNearest, matches, metersBetween, nearestEdge, pointsOf, polygonsOf, scatterIn, sceneTreesLook, sceneTreesOf, shadeOf, symbolScale, tierCap, toMeters, type FeatureLike } from './scene-trees';

const O: [number, number] = [23.55, 46.77];
const at = (x: number, y: number) => fromMeters(x, y, O);
/** A square wood of 400 m with a square clearing of 100 m in its middle, its south-west corner at O. */
const wood: FeatureLike = { geometry: { type: 'MultiPolygon', coordinates: [[[at(0, 0), at(400, 0), at(400, 400), at(0, 400), at(0, 0)], [at(150, 150), at(250, 150), at(250, 250), at(150, 250), at(150, 150)]]] }, properties: { kind: 'wood', named: 'hoia' } };
const pt = (x: number, y: number, properties: Record<string, unknown>): FeatureLike => ({ geometry: { type: 'Point', coordinates: at(x, y) }, properties });

describe('scene trees: where they stand', () => {
  it('is off by default and drops a group without a crown color', () => {
    expect(SCENE_TREES.enabled).toBe(false);
    expect(sceneTreesLook(undefined).enabled).toBe(false);
    const look = sceneTreesLook({ sceneTrees: { enabled: true, groups: [{ id: 'a', crown: '#CC79A7' }, { id: 'b' }] } });
    expect(look.groups.map((g) => g.id)).toEqual(['a']);
  });

  it('keeps only the features that hold every pair, and the month when asked (lists as JSON text too)', () => {
    expect(matches({ family: 'flowers', how: 'observed' }, { family: 'flowers', how: 'observed' })).toBe(true);
    expect(matches({ family: 'flowers', how: 'illustrative' }, { family: 'flowers', how: 'observed' })).toBe(false);
    expect(matches({ months: [3, 4] }, undefined, 4)).toBe(true);
    expect(matches({ months: '[3,4]' }, undefined, 4)).toBe(true);
    expect(matches({ months: [5] }, undefined, 4)).toBe(false);
    expect(matches({}, undefined, 4)).toBe(false);
    expect(matches({ named: null }, { named: null })).toBe(true);
    expect(matches({}, { named: null })).toBe(true);
  });

  it('stands one tree per observed point, once, and none on what is not a point', () => {
    const fs = [pt(0, 0, { family: 'flowers', how: 'observed', months: [3, 4] }), pt(0, 0, { family: 'flowers', how: 'observed', months: [3, 4] }), pt(50, 0, { family: 'flowers', how: 'observed', months: [5] }), pt(90, 0, { family: 'bread', how: 'mapped' }),
      { geometry: { type: 'LineString', coordinates: [at(0, 0), at(10, 10)] }, properties: { family: 'flowers', how: 'illustrative' } }];
    expect(pointsOf(fs, { family: 'flowers', how: 'observed' }).length).toBe(2);
    expect(pointsOf(fs, { family: 'flowers', how: 'observed' }, 4).length).toBe(1);
    expect(pointsOf(fs, { family: 'flowers', how: 'illustrative' }).length).toBe(0);
  });

  it('finds the densest cluster and its count', () => {
    const pts = [at(0, 0), at(20, 10), at(-15, 30), at(40, -20), at(2000, 2000), at(2010, 2000)];
    const c = densestCluster(pts, 150)!;
    expect(c.count).toBe(4);
    expect(metersBetween(c.center, at(11.25, 5))).toBeLessThan(0.5);
    expect(densestCluster([], 150)).toBeNull();
  });

  it('finds the outline point nearest to a place, its distance and the bearing from it to the place', () => {
    const e = nearestEdge(polygonsOf([wood], { kind: 'wood', named: 'hoia' }), at(600, 200))!;
    const [x, y] = toMeters(e.at, O);
    expect(x).toBeCloseTo(400, 0); expect(y).toBeCloseTo(200, 0);
    expect(e.meters).toBeCloseTo(200, 0);
    expect(e.bearing).toBeCloseTo(90, 0);
    expect(nearestEdge([], O)).toBeNull();
    const se = nearestEdge(polygonsOf([wood]), at(500, -100))!;
    expect(se.bearing).toBeCloseTo(135, 0);
  });

  it('knows inside from outside and from a clearing', () => {
    const rings = polygonsOf([wood])[0].map((r) => r.map((p) => toMeters(p, O)));
    expect(inPolygon([50, 50], rings)).toBe(true);
    expect(inPolygon([200, 200], rings)).toBe(false);
    expect(inPolygon([450, 50], rings)).toBe(false);
  });

  it('scatters drawn trees only inside the wood and the radius, the same every time, the nearest first, capped', () => {
    const polys = polygonsOf([wood], { kind: 'wood' });
    const near = at(400, 200);
    const a = scatterIn(polys, near, 180, 20, 1000, 19);
    expect(a.length).toBeGreaterThan(60);
    expect(scatterIn(polys, near, 180, 20, 1000, 19)).toEqual(a);
    const rings = polys[0].map((r) => r.map((p) => toMeters(p, O)));
    for (const p of a) { expect(metersBetween(p, near)).toBeLessThanOrEqual(180.5); expect(inPolygon(toMeters(p, O), rings)).toBe(true); }
    const d = a.map((p) => metersBetween(p, near));
    expect([...d].sort((x, y) => x - y)).toEqual(d);
    const few = scatterIn(polys, near, 180, 20, 25, 19);
    expect(few).toEqual(a.slice(0, 25));
    expect(scatterIn(polys, near, 180, 20, 1000, 20)).not.toEqual(a);
    expect(scatterIn(polys, at(5000, 5000), 180, 20, 1000)).toEqual([]);
    // the trees are a grid on the ground: no two closer than a fifth of the spacing
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) expect(metersBetween(a[i], a[j])).toBeGreaterThan(3.9);
  });

  it('caps by the quality tier and keeps every group', () => {
    expect(tierCap(800, 0)).toBe(800);
    expect(tierCap(800, 1)).toBe(480);
    expect(tierCap(800, 3)).toBe(160);
    expect(tierCap(800, 9)).toBe(160);
    const look = sceneTreesLook({ sceneTrees: { enabled: true, max: 100, groups: [{ id: 'data', crown: '#CC79A7' }, { id: 'wood', crown: '#009E73', max: 300 }] } });
    const few = Array.from({ length: 8 }, (_, i) => at(i * 10, 0)), many = Array.from({ length: 300 }, (_, i) => at((i % 20) * 12, 500 + Math.floor(i / 20) * 12));
    const full = sceneTreesOf(look, [few, many], 0);
    expect(full.length).toBeLessThanOrEqual(100);
    expect(full.filter((t) => t.group === 0).length).toBeGreaterThanOrEqual(1);
    const low = sceneTreesOf(look, [few, many], 3);
    expect(low.length).toBeLessThanOrEqual(20);
    expect(low.some((t) => t.group === 0) && low.some((t) => t.group === 1)).toBe(true);
    expect(sceneTreesOf(look, [few, many], 0)).toEqual(full);
    expect(keepNearest(few, 3, at(0, 0))).toEqual(few.slice(0, 3));
  });

  it('gives each tree its own shape from where it stands, the same every time', () => {
    const look = sceneTreesLook({ sceneTrees: { enabled: true, size: 2, groups: [{ id: 'a', crown: '#CC79A7', size: 1.5 }] } });
    const [t] = sceneTreesOf(look, [[at(10, 10)]]);
    expect(t.crown).toBeGreaterThanOrEqual(2.1 * 3); expect(t.crown).toBeLessThanOrEqual(3.1 * 3);
    expect(t.trunk).toBeGreaterThanOrEqual(1.8 * 3); expect(t.trunk).toBeLessThanOrEqual(2.6 * 3);
    expect(sceneTreesOf(look, [[at(10, 10)]])[0]).toEqual(t);
  });

  it('keeps a symbol a least size on screen and lets it be true to size close up', () => {
    expect(symbolScale(4, 0, 3)).toBe(1);
    expect(symbolScale(4, 14, 0.2)).toBe(1);                 // 8 m across is 40 px at 0.2 m/px
    expect(symbolScale(4, 14, 3.27)).toBeCloseTo((14 * 3.27) / 8, 6);   // zoom 14: grown to 14 px
  });

  it('rises after `after`, eased, each tree a little later, and stands at once without `grow`', () => {
    const look = { grow: 1, after: 2 };
    expect(growAt(1.9, 5, look)).toBe(0);
    expect(growAt(3.1, 5, look)).toBe(1);
    const mid = growAt(2.5, 5, look);
    expect(mid).toBeGreaterThanOrEqual(0); expect(mid).toBeLessThanOrEqual(1);
    expect(growAt(2.5, 5, look)).toBe(mid);
    expect(growAt(0, 5, { grow: 0, after: 9 })).toBe(1);
  });

  it('makes the second flat tone by scaling the color', () => {
    expect(shadeOf('#CC79A7', 1)).toBe('#cc79a7');
    expect(shadeOf('#ffffff', 0.5)).toBe('#808080');
    expect(shadeOf('nope', 0.5)).toBe('nope');
  });
});
