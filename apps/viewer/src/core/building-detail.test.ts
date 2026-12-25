import { describe, expect, it } from 'vitest';
import { BUILDING_DETAIL, DETAIL_PLASTERS, boxTriangles, corniceProfile, detailColour, insideRings, parapetOn, parapetProfile, plasterFamily, roofClutter, roofTint, sweepRing, sweepTriangles, type Pt2 } from './building-detail';
import { buildingFrame } from './facade-real';
import { fxDefaults } from './fx';

// A 20 x 10 m block, counter-clockwise, with a 6 x 4 m courtyard, clockwise (as core/tile-merge orients the rings).
const outer: Pt2[] = [[0, 0], [20, 0], [20, 10], [0, 10], [0, 0]];
const yard: Pt2[] = [[7, 3], [7, 7], [13, 7], [13, 3], [7, 3]];
const tris = (t: { pos: number[] }) => t.pos.length / 9;
const bounds = (t: { pos: number[] }) => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < t.pos.length; i += 3) { x0 = Math.min(x0, t.pos[i]); x1 = Math.max(x1, t.pos[i]); y0 = Math.min(y0, t.pos[i + 1]); y1 = Math.max(y1, t.pos[i + 1]); z0 = Math.min(z0, t.pos[i + 2]); z1 = Math.max(z1, t.pos[i + 2]); }
  return { x0, x1, y0, y1, z0, z1 };
};

describe('building detail: off by default', () => {
  it('is disabled in the default fx, so no existing day changes', () => {
    expect(BUILDING_DETAIL.enabled).toBe(false);
    expect(fxDefaults().buildingDetail.enabled).toBe(false);
  });
});

describe('sweepRing: the parapet and the cornice along a footprint', () => {
  it('a parapet on a rectangle: 3 faces x 4 walls x 2 triangles, inside the footprint, as tall as asked', () => {
    const p = parapetProfile(0.9, 0.3), t = sweepRing(outer, p);
    expect(tris(t)).toBe(sweepTriangles(4, p));
    expect(tris(t)).toBe(24);
    const b = bounds(t);
    expect([b.x0, b.x1, b.y0, b.y1]).toEqual([0, 20, 0, 10]); // never outside the wall
    expect(b.z0).toBe(0); expect(b.z1).toBeCloseTo(0.9);
  });
  it('its inner face is mitred 0.3 m inside at the corners (no gap, no overlap)', () => {
    const t = sweepRing(outer, parapetProfile(0.9, 0.3));
    const inner: number[][] = [];
    for (let i = 0; i < t.pos.length; i += 3) if (t.nrm[i + 2] === 0 && Math.abs(t.pos[i] - 0.3) < 1e-9 && Math.abs(t.pos[i + 1] - 0.3) < 1e-9) inner.push([t.pos[i], t.pos[i + 1]]);
    expect(inner.length).toBeGreaterThan(0); // the corner (0,0) moved to (0.3, 0.3) on both walls that meet there
  });
  it('normals: the outer face looks out of the wall, the top up, the inner face into the roof', () => {
    const t = sweepRing(outer, parapetProfile(0.9, 0.3));
    // the first wall runs east along y = 0: out is south (0, -1)
    expect([t.nrm[0], t.nrm[1], t.nrm[2]].map((v) => Math.round(v) + 0)).toEqual([0, -1, 0]);
    expect([t.nrm[18], t.nrm[19], t.nrm[20]].map((v) => Math.round(v) + 0)).toEqual([0, 0, 1]);
    expect([t.nrm[36], t.nrm[37], t.nrm[38]].map((v) => Math.round(v) + 0)).toEqual([0, 1, 0]);
    for (let i = 0; i < t.nrm.length; i += 3) expect(Math.hypot(t.nrm[i], t.nrm[i + 1], t.nrm[i + 2])).toBeCloseTo(1);
  });
  it('triangles are wound counter-clockwise seen from the side their normal looks to (front faces)', () => {
    for (const prof of [parapetProfile(0.9, 0.3), corniceProfile(0.25, 0.35)]) for (const ring of [outer, yard]) {
      const t = sweepRing(ring, prof);
      for (let i = 0; i < t.pos.length; i += 9) {
        const a = t.pos.slice(i, i + 3), b = t.pos.slice(i + 3, i + 6), c = t.pos.slice(i + 6, i + 9);
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        expect(g[0] * t.nrm[i] + g[1] * t.nrm[i + 1] + g[2] * t.nrm[i + 2]).toBeGreaterThan(0);
      }
    }
  });
  it('a courtyard (an inner ring): the parapet stands on the building, not in the yard', () => {
    const t = sweepRing(yard, parapetProfile(0.9, 0.3)), b = bounds(t);
    expect(b.x0).toBeCloseTo(6.7); expect(b.x1).toBeCloseTo(13.3); expect(b.y0).toBeCloseTo(2.7); expect(b.y1).toBeCloseTo(7.3);
    // and its outer face looks into the yard: the first edge runs north along x = 7, the yard is to the east
    expect(Math.round(t.nrm[0])).toBe(1);
  });
  it('the cornice stands out of the wall by its projection and hangs under the roof line', () => {
    const b = bounds(sweepRing(outer, corniceProfile(0.25, 0.35)));
    expect(b.x0).toBeCloseTo(-0.25); expect(b.x1).toBeCloseTo(20.25); expect(b.z0).toBeCloseTo(-0.35); expect(b.z1).toBe(0);
  });
  it('no geometry along a tile cut or a degenerate edge; the neighbours end square on it', () => {
    const cut = [false, true, false, false];
    const t = sweepRing(outer, parapetProfile(0.9, 0.3), cut);
    expect(tris(t)).toBe(18);
    const b = bounds(t);
    expect(b.x1).toBe(20); // the south wall still reaches the cut, square
    expect(tris(sweepRing([[0, 0], [10, 0], [10, 0.01], [10, 10], [0, 10], [0, 0]], parapetProfile(0.9, 0.3)))).toBe(24);
  });
  it('a very sharp corner is squared off, never a spike', () => {
    const spike: Pt2[] = [[0, 0], [30, 0], [0, 1], [0, 0]];
    const b = bounds(sweepRing(spike, corniceProfile(0.25, 0.35)));
    expect(b.x1).toBeLessThan(30 + 0.25 * 3 + 1e-6);
  });
  it('fewer than three edges: nothing', () => { expect(tris(sweepRing([[0, 0], [1, 0], [0, 0]], parapetProfile(1, 0.3)))).toBe(0); });
});

describe('parapetOn: only where the data allows', () => {
  it('a tagged flat roof takes one in both modes, as data', () => {
    expect(parapetOn({ roof: 'flat' }, 'tagged')).toBe('data');
    expect(parapetOn({ roof: 'flat' }, 'flat')).toBe('data');
  });
  it('an untagged roof only in the decorative mode, and it says so', () => {
    expect(parapetOn({}, 'tagged')).toBeNull();
    expect(parapetOn({}, 'flat')).toBe('decorative');
  });
  it('never under a drawn roof shape, a tagged shape we do not draw, or when off', () => {
    expect(parapetOn({ roof: 'gabled' }, 'flat')).toBeNull();
    expect(parapetOn({ roof: 'sawtooth' }, 'flat')).toBeNull();
    expect(parapetOn({ roof: 'flat' }, 'off')).toBeNull();
  });
  it('a historic building keeps its plain top unless its flat roof is tagged', () => {
    expect(parapetOn({ historic: 1 }, 'flat')).toBeNull();
    expect(parapetOn({ kind: 'church' }, 'flat')).toBeNull();
    expect(parapetOn({ year: 1880 }, 'flat')).toBeNull();
    expect(parapetOn({ historic: 1, roof: 'flat' }, 'flat')).toBe('data');
  });
});

describe('the palette: the tagged colour first, the rest decorative and named so', () => {
  it('building:colour wins in both modes and is marked data', () => {
    expect(detailColour({ colour: '#aa5533' }, 0.3, 'real')).toEqual({ color: '#aa5533', src: 'data' });
    expect(detailColour({ colour: '#aa5533' }, 0.3, 'decorative')).toEqual({ color: '#aa5533', src: 'data' });
  });
  it('without a tagged colour: nothing in real, a plaster marked decorative in decorative, nothing when off', () => {
    expect(detailColour({}, 0.3, 'real')).toBeNull();
    expect(detailColour({}, 0.3, 'off')).toBeNull();
    const c = detailColour({ historic: 1 }, 0.3, 'decorative');
    expect(c?.src).toBe('decorative');
    expect(DETAIL_PLASTERS.centre).toContain(c?.color);
  });
  it('a malformed colour is not trusted', () => { expect(detailColour({ colour: 'reddish' }, 0.3, 'real')).toBeNull(); });
  it('the family follows what the data records', () => {
    expect(plasterFamily({ kind: 'church' })).toBe('stone');
    expect(plasterFamily({ historic: 1, kind: 'apartments' })).toBe('centre');
    expect(plasterFamily({ kind: 'industrial' })).toBe('works');
    expect(plasterFamily({ kind: 'apartments', h: 32 })).toBe('blocks');
    expect(plasterFamily({ levels: 10 })).toBe('blocks');
    expect(plasterFamily({ kind: 'house' })).toBe('houses');
    expect(plasterFamily({ roof: 'gabled', roof_src: 'inferred' })).toBe('houses');
    expect(plasterFamily({ kind: 'office', h: 6.4 })).toBe('centre');
    expect(plasterFamily({})).toBe('houses'); // an unknown height drawn at 9 m is not a block
  });
  it('is deterministic per building and varies between neighbours', () => {
    const a = detailColour({ historic: 1 }, 0.123, 'decorative'), b = detailColour({ historic: 1 }, 0.123, 'decorative');
    expect(a).toEqual(b);
    const seen = new Set(Array.from({ length: 60 }, (_, i) => detailColour({ historic: 1 }, i / 60, 'decorative')!.color));
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });
  it('every plaster is a light, low-saturation colour (a wall, not a signal)', () => {
    for (const list of Object.values(DETAIL_PLASTERS)) for (const hex of list) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      expect(max).toBeGreaterThan(0.7);
      expect(max - min).toBeLessThan(0.4);
    }
  });
});

describe('roofTint: a tone per roof (decorative)', () => {
  it('stays within 12 % of the theme roof colour, deterministic, and leaves a non-hex value alone', () => {
    const base = '#b4633f', r0 = parseInt(base.slice(1, 3), 16);
    for (let i = 0; i < 40; i++) {
      const c = roofTint(base, i / 40), r = parseInt(c.slice(1, 3), 16);
      expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(r / r0).toBeGreaterThan(0.87); expect(r / r0).toBeLessThan(1.13);
    }
    expect(roofTint(base, 0.4)).toBe(roofTint(base, 0.4));
    expect(roofTint('', 0.4)).toBe('');
  });
});

describe('the rooftop objects (decorative)', () => {
  const frame = buildingFrame([outer]);
  it('none at density 0 or on a tiny roof', () => {
    expect(roofClutter([outer, yard], frame, 0.4, 0)).toEqual([]);
    const small: Pt2[] = [[0, 0], [3, 0], [3, 3], [0, 3], [0, 0]];
    expect(roofClutter([small], buildingFrame([small]), 0.4, 1)).toEqual([]);
  });
  it('every object stands on the roof, clear of the edges and of the courtyard, along the roof own axis', () => {
    const big: Pt2[] = [[0, 0], [60, 0], [60, 40], [0, 40], [0, 0]], hole: Pt2[] = [[20, 10], [20, 30], [40, 30], [40, 10], [20, 10]];
    const f = buildingFrame([big]);
    let n = 0;
    for (let s = 0; s < 20; s++) for (const b of roofClutter([big, hole], f, s / 20, 1)) {
      n++;
      const at = insideRings([big, hole], b.x, b.y);
      expect(at.inside).toBe(true);
      expect(at.edge).toBeGreaterThanOrEqual(1.2);
      expect(b.angle).toBe(f.angle);
    }
    expect(n).toBeGreaterThan(20);
  });
  it('is capped per roof and deterministic', () => {
    const big: Pt2[] = [[0, 0], [200, 0], [200, 200], [0, 200], [0, 0]], f = buildingFrame([big]);
    const a = roofClutter([big], f, 0.37, 1), b = roofClutter([big], f, 0.37, 1);
    expect(a.length).toBeLessThanOrEqual(12);
    expect(a).toEqual(b);
    expect(a.filter((x) => x.kind === 'stair').length).toBeLessThanOrEqual(1);
  });
  it('a box is 4 sides and a top, 10 triangles, as tall as it says', () => {
    const t = boxTriangles({ x: 5, y: 5, w: 2, d: 1, h: 1.5, angle: 0.3, kind: 'unit' });
    expect(tris(t)).toBe(10);
    expect(bounds(t).z1).toBe(1.5);
  });
  it('insideRings: a point in the courtyard is outside the building', () => {
    expect(insideRings([outer, yard], 10, 5).inside).toBe(false);
    expect(insideRings([outer, yard], 3, 5).inside).toBe(true);
    expect(insideRings([outer, yard], 3, 5).edge).toBeCloseTo(3);
  });
});

// The roofs' tones round the photo median, deterministic by building.
import { roofVary } from './building-detail';
describe('roof tones varied round the photo median', () => {
  const hsl = (c: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return (mx + mn) / 2; };
  it('is the same for the same building, none at k 0, within +-9 % lightness', () => {
    expect(roofVary('#a0614f', 12345)).toBe(roofVary('#a0614f', 12345));
    expect(roofVary('#a0614f', 12345, 0)).toBe('#a0614f');
    const l0 = hsl('#a0614f');
    for (let s = 1; s < 200; s += 7) { const l = hsl(roofVary('#a0614f', s)); expect(Math.abs(l / l0 - 1)).toBeLessThanOrEqual(0.095); }
    expect(new Set(Array.from({ length: 20 }, (_, i) => roofVary('#a0614f', i * 101))).size).toBeGreaterThan(10);
  });
});
