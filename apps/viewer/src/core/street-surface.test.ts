import { describe, expect, it } from 'vitest';
import { AreaGrid, buildStreetSurface, centreSolid, densify, EdgeGrid, fitAlong, fitFootway, kerbShadow, MARK, paintCoverage, STREET_SURFACE, SURFACE_LIFT } from './street-surface';
import { fxDefaults } from './fx';
import { paintUntil } from '../map/street-surface';

describe('street surface', () => {
  it('is off by default and starts above street zoom', () => {
    expect(fxDefaults().streetSurface.enabled).toBe(false);
    // The colours are drawn as given (sRGB), the asphalt a mid grey, the footway not white.
    expect(parseInt(STREET_SURFACE.asphalt.slice(1, 3), 16)).toBeGreaterThan(0x60);
    expect(parseInt(STREET_SURFACE.footway.slice(1, 3), 16)).toBeLessThan(0xa0);
    expect(STREET_SURFACE.fromZoom).toBeGreaterThanOrEqual(17.6);
  });

  it('densifies a line so no piece is longer than the step', () => {
    const d = densify([[0, 0], [20, 0], [20, 3]], 6);
    for (let i = 1; i < d.length; i++) expect(Math.hypot(d[i][0] - d[i - 1][0], d[i][1] - d[i - 1][1])).toBeLessThanOrEqual(6 + 1e-9);
    expect(d[0]).toEqual([0, 0]);
    expect(d[d.length - 1]).toEqual([20, 3]);
  });

  it('builds the carriageway flat and the footways a kerb higher, with the kerb faces facing the street', () => {
    const { road, walk } = buildStreetSurface([{ coords: [[0, 0], [10, 0]], z: [100, 100], width: 8, footway: 2, marks: 1, seed: 0.3 }], 0.14);
    expect(road.count).toBe(6);
    expect(walk.count).toBe(24); // two faces + two footways, 6 vertices each
    for (let i = 0; i < road.count; i++) {
      expect(road.positions[i * 3 + 2]).toBeCloseTo(100 + SURFACE_LIFT, 5);
      expect(Math.abs(road.road[i * 3 + 1])).toBeCloseTo(4, 5);
    }
    let top = 0, faces = 0;
    for (let i = 0; i < walk.count; i++) {
      const nz = walk.normals[i * 3 + 2], ny = walk.normals[i * 3 + 1], across = walk.road[i * 3 + 1];
      if (nz === 1) { top++; expect(walk.positions[i * 3 + 2]).toBeCloseTo(100 + SURFACE_LIFT + 0.14, 5); expect(Math.abs(across)).toBeGreaterThanOrEqual(4 - 1e-6); }
      else { faces++; expect(Math.sign(ny)).toBe(-Math.sign(across)); }
    }
    expect(top).toBe(12);
    expect(faces).toBe(12);
  });

  it('follows the ground across: the outer edges at their own height (W6b)', () => {
    const { walk, road } = buildStreetSurface([{ coords: [[0, 0], [10, 0]], z: [100, 100], zSide: [[100, 97], [100, 97]], width: 8, footway: 2, marks: 0, seed: 0 }], 0.14);
    let lowest = Infinity;
    for (let i = 0; i < walk.count; i++) lowest = Math.min(lowest, walk.positions[i * 3 + 2]);
    expect(lowest).toBeCloseTo(97 + SURFACE_LIFT + 0.14, 5); // the right footway's outer edge, a kerb up, on the bank
    for (let i = 0; i < road.count; i++) if (road.road[i * 3 + 1] < 0) expect(road.positions[i * 3 + 2]).toBeCloseTo(100 - 3 * 4 / 6 + SURFACE_LIFT, 5);
  });

  it('a service lane gets no footway', () => {
    expect(buildStreetSurface([{ coords: [[0, 0], [10, 0]], width: 3.5, footway: 0, marks: 0, seed: 0 }]).walk.count).toBe(0);
  });

  it('casts the kerb shadow only with the Sun behind the kerb, longer as it gets lower', () => {
    const low = [Math.cos(0.09), 0, Math.sin(0.09)] as [number, number, number];
    expect(kerbShadow(0.14, low, [1, 0])).toBeGreaterThan(1);
    expect(kerbShadow(0.14, low, [-1, 0])).toBe(0);
    expect(kerbShadow(0.14, [0.5, 0, 0.866], [1, 0])).toBeCloseTo(0.14 * 0.5 / 0.866, 5);
    expect(kerbShadow(0.14, [1, 0, -0.1], [1, 0])).toBe(0);
  });

  it('keeps a marking at least 1.5 px wide and its weight the same', () => {
    expect(paintCoverage(0.12, 0.01)).toEqual({ width: 0.12, gain: 1 });
    const far = paintCoverage(0.12, 0.2);
    expect(far.width).toBeCloseTo(0.3, 6);
    expect(far.width * far.gain).toBeCloseTo(0.12, 6);
  });

  it('fades the basemap paint out over the half zoom before the surface, from its own opacity', () => {
    expect(paintUntil(['interpolate', ['linear'], ['zoom'], 16, 0, 17, 0.9], 19)).toEqual(['interpolate', ['linear'], ['zoom'], 16, 0, 17, 0.9, 18.5, 0.9, 19, 0]);
    expect((paintUntil(0.5, 10) as unknown[])[9]).toBe(17.6);
  });
});

describe('No NaN in the street and garden shaders, colours as written', () => {
  it('has no pow() with a base that can go negative, and both layers keep the hex as sRGB', async () => {
    const fs = await import('node:fs');
    const street = fs.readFileSync(new URL('../three/street-surface-layer.ts', import.meta.url), 'utf8');
    const renewal = fs.readFileSync(new URL('../three/renewal-layer.ts', import.meta.url), 'utf8');
    for (const m of street.matchAll(/pow\(([^,]+),/g)) expect(m[1]).toMatch(/^clamp\(/);
    for (const src of [street, renewal]) {
      expect(src).toContain('THREE.LinearSRGBColorSpace');
      expect(src).not.toMatch(/value\.set\('#|value\.set\((L|banks|gardens|sky)\b/);
    }
  });

  it('dashes the centre line on the straight and runs it continuous in a curve and by a junction', () => {
    // 120 m straight, then a quarter circle of radius 40 m in 6 m pieces, then straight again
    const pts: [number, number][] = [];
    for (let x = 0; x <= 120; x += 6) pts.push([x, 0]);
    for (let a = 6 / 40; a < Math.PI / 2; a += 6 / 40) pts.push([120 + 40 * Math.sin(a), 40 - 40 * Math.cos(a)]);
    for (let y = 40; y <= 160; y += 6) pts.push([160, y]);
    const solid = centreSolid(pts);
    expect(solid.length).toBe(pts.length - 1);
    const mid = (k: number) => [(pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2];
    solid.forEach((s, k) => {
      const [x, y] = mid(k);
      if (x < 90 && y === 0) expect(s).toBe(false); // straight, well before the curve
      if (x > 125 && x < 155 && y > 5 && y < 35) expect(s).toBe(true); // in the curve
      if (x === 160 && y > 75 && y < 150) expect(s).toBe(false); // straight after it
    });
    // a junction at the start: continuous over its first 15 m, dashed after
    const j = pts.map((_, k) => k === 0);
    const sj = centreSolid(pts, j);
    expect(sj[0] && sj[1]).toBe(true);
    expect(sj[5]).toBe(false);
    // a gentle bend (2 degrees per 6 m, 10 per 30 m is the limit): still dashed
    const gentle: [number, number][] = [[0, 0]];
    let h = 0;
    for (let k = 0; k < 20; k++) { h += (1.5 * Math.PI) / 180; const p = gentle[gentle.length - 1]; gentle.push([p[0] + 6 * Math.cos(h), p[1] + 6 * Math.sin(h)]); }
    expect(centreSolid(gentle).every((s) => !s)).toBe(true);
    expect(MARK.solid & (MARK.centre | MARK.lanes | MARK.edges)).toBe(0);
  });

  it('carries the continuous mark per segment into the carriageway', () => {
    const { road } = buildStreetSurface([{ coords: [[0, 0], [10, 0], [20, 0]], width: 7, footway: 0, marks: MARK.centre, seed: 0, solid: [false, true] }]);
    expect(road.line[2]).toBe(MARK.centre);
    expect(road.line[6 * 4 + 2]).toBe(MARK.centre | MARK.solid);
  });

  it('fits a narrow footway between the carriageway and a building, never into it', () => {
    // nothing near: the street as drawn
    expect(fitFootway(4, 1.75, Infinity, Infinity)).toEqual({ hw: 4, left: 1.75, right: 1.75 });
    // a block 5 m from the axis on the left: the carriageway narrows to 3.25, the footway keeps 1.75
    const f = fitFootway(4, 1.75, 5, Infinity);
    expect(f.hw).toBeCloseTo(3.25, 6);
    expect(f.hw + f.left).toBeLessThanOrEqual(5 + 1e-9);
    expect(f.left).toBeCloseTo(1.75, 6);
    expect(f.hw + f.right).toBeCloseTo(5.75, 6); // the other side reaches the street's full width
    // a block right at the kerb of a narrow street: the carriageway at its least, no footway there
    const g = fitFootway(2.75, 1.75, 2.6, Infinity);
    expect(g.hw).toBeCloseTo(2.5, 6);
    expect(g.left).toBe(0);
  });

  it('measures the clearance to the buildings and eases the half width along the line', () => {
    // a building from x 40 to 60, its face 5 m left of the axis (y = 5 .. 20)
    const grid = new EdgeGrid([[[40, 5], [60, 5], [60, 20], [40, 20], [40, 5]]]);
    expect(grid.ray(50, 0, 0, 1, 10)).toBeCloseTo(5, 6);
    expect(grid.ray(50, 0, 0, -1, 10)).toBe(Infinity);
    const pts: [number, number][] = [];
    for (let x = 0; x <= 100; x += 5) pts.push([x, 0]);
    const fit = fitAlong(pts, 4, 1.75, grid);
    pts.forEach(([x], i) => {
      if (x >= 40 && x <= 60) { expect(fit.hw[i] + fit.left[i]).toBeLessThanOrEqual(5 + 1e-9); expect(fit.left[i]).toBeGreaterThan(1.5); }
      if (x <= 20 || x >= 80) { expect(fit.hw[i]).toBe(4); expect(fit.left[i]).toBeCloseTo(1.75, 6); }
      if (i > 0) expect(Math.abs(fit.hw[i] - fit.hw[i - 1])).toBeLessThanOrEqual(0.1 * 5 + 1e-9);
    });
    // and the mesh: no footway vertex past the building's face where it stands
    const { walk } = buildStreetSurface([{ coords: pts, width: 8, footway: 1.75, marks: 0, seed: 0, hw: fit.hw, walkL: fit.left, walkR: fit.right }]);
    for (let i = 0; i < walk.count; i++) {
      const x = walk.positions[i * 3], y = walk.positions[i * 3 + 1];
      if (x >= 40 && x <= 60) expect(y).toBeLessThanOrEqual(5 + 1e-6);
    }
  });

  it('gives way to a sidewalk OpenStreetMap tags (fx.kerbs) on that side only', () => {
    const pts: [number, number][] = [[0, 0], [10, 0], [20, 0]];
    // a tagged sidewalk band on the left, 4 to 6 m from the axis
    const tagged = new AreaGrid([[[-5, 4], [25, 4], [25, 6], [-5, 6], [-5, 4]]]);
    expect(tagged.has(10, 5)).toBe(true);
    expect(tagged.has(10, -5)).toBe(false);
    const fit = fitAlong(pts, 4, 1.75, null, 0.1, tagged);
    expect(fit.left).toEqual([0, 0, 0]);
    expect(fit.right).toEqual([1.75, 1.75, 1.75]);
  });
});
