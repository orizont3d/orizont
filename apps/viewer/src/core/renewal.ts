// Two realistic changes of the future city, both illustrative ("Rain gardens and river banks are illustrative"). (1)
// The Somes renatured: its concrete / grass slope banks drawn as low stepped terraces of grass and stone going down to
// the water, reeds at the water's edge, on ~400 m around the camera. The water line and the riverbed stay the real
// ones (the basemap's OSM water polygons, class river): only the bank is drawn, on the land side of the real edge. (2)
// Rain gardens on the main streets: low beds of tall grass, plants and gravel along the kerb, in place of part of the
// kerbside parking, on the carriageway's edge as W6 (core/street-surface.ts) lays it out (its widths, its kerb: none
// is drawn again). Pure numbers here; tested. Drawn by three/renewal-layer.ts.

export const RIVER_BANKS = {
  enabled: false,
  /** Metres around the camera that are built; faded out over the last 30 %. */
  range: 380,
  /** The basemap's water classes that get the banks (OpenMapTiles `water.class`). */
  classes: ['river'] as string[],
  /** Terraces (steps), each `tread` metres deep and `rise` metres high; then a grass slope `slope` m back to the ground. */
  steps: 3,
  tread: 2.4,
  rise: 0.3,
  slope: 3,
  /** Reeds at the water's edge: height (m) and the share of the bank that has them. */
  reeds: 1.3,
  reedShare: 0.6,
  grass: '#6b7f3e',
  stone: '#a8a296',
  reed: '#a39a62',
};
export type RiverBanksLook = typeof RIVER_BANKS;

export const RAIN_GARDENS = {
  enabled: false,
  range: 320,
  fromZoom: 17.5,
  /** The road classes that get them (the main streets). */
  classes: ['primary', 'secondary', 'tertiary'] as string[],
  /** The bed's width (m, a parking lane is ~2 m), height over the asphalt (m), and its plants' height (m). */
  width: 1.6,
  height: 0.1,
  plants: 0.55,
  /** A bed every `period` metres along each kerb, `length` metres long (+ up to 40 %), `share` of the slots planted
   *  (the rest stays kerbside parking or a driveway). */
  period: 16,
  length: 8,
  share: 0.7,
  bed: '#7c7a5a',
  plant: '#6f7d3c',
  gravel: '#9b9386',
};
export type RainGardensLook = typeof RAIN_GARDENS;

export function riverBanksLook(fx: Record<string, unknown> | undefined): RiverBanksLook {
  return { ...RIVER_BANKS, ...((fx?.riverBanks ?? {}) as Partial<RiverBanksLook>) };
}
export function rainGardensLook(fx: Record<string, unknown> | undefined): RainGardensLook {
  return { ...RAIN_GARDENS, ...((fx?.rainGardens ?? {}) as Partial<RainGardensLook>) };
}

/** Material of a vertex (aMat.x): grass tread, stone riser, reeds / tall plants (alpha cut), the garden's bed. */
export const KIND = { grass: 0, stone: 1, blades: 2, bed: 3 } as const;

export interface RenewalBuffers { positions: Float32Array; normals: Float32Array; mat: Float32Array; count: number }
type Acc = { pos: number[]; nrm: number[]; mat: number[] };
const acc = (): Acc => ({ pos: [], nrm: [], mat: [] });
const pack = (b: Acc): RenewalBuffers => ({ positions: new Float32Array(b.pos), normals: new Float32Array(b.nrm), mat: new Float32Array(b.mat), count: b.pos.length / 3 });
/** v: four corners [x, y, z, u, w] a, b (start), c, d (end); triangles a b c, c b d. */
function quad(b: Acc, v: number[][], n: [number, number, number], kind: number, seed: number) {
  for (const k of [0, 1, 2, 2, 1, 3]) { const p = v[k]; b.pos.push(p[0], p[1], p[2]); b.nrm.push(...n); b.mat.push(kind, p[3], p[4], seed); }
}

/** A deterministic hash in [0, 1). */
export function hash01(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Signed area of a ring (m2, local x east / y north): > 0 counter-clockwise. */
export function ringArea(r: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}

/** The bank's profile across, from the water's edge (d = 0) to the ground: [d, h] points; risers vertical. */
export function bankProfile(L: Pick<RiverBanksLook, 'steps' | 'tread' | 'rise' | 'slope'>): [number, number][] {
  const out: [number, number][] = [[0, 0]];
  for (let k = 0; k < L.steps; k++) {
    const h = L.rise * (k + 0.5);
    out.push([k * L.tread, h], [(k + 1) * L.tread, h]);
  }
  out.push([L.steps * L.tread + L.slope, 0]);
  return out;
}

/** Per-vertex land-side normals (mitred, capped) of a closed ring; `land` = +1 the land is right of travel. */
function mitres(r: [number, number][], land: number): [number, number][] {
  const n = r.length, seg: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    seg.push([((q[1] - p[1]) / l) * land, (-(q[0] - p[0]) / l) * land]);
  }
  return r.map((_, i) => {
    const a = seg[(i - 1 + n) % n], b = seg[i];
    let mx = a[0] + b[0], my = a[1] + b[1];
    const ml = Math.hypot(mx, my);
    if (ml < 1e-6) return b;
    mx /= ml; my /= ml;
    const cos = Math.max(0.5, mx * b[0] + my * b[1]);
    return [mx / cos, my / cos];
  });
}

export interface BankRing { coords: [number, number][]; z?: number[]; hole: boolean; keep?: boolean[]; seed: number }

/** The banks along water rings (local metres; the ring closed implicitly). `keep[i]` says whether segment i -> i+1 is
 *  drawn (its tile's own, within range). The land is outside an outer ring, inside a hole. */
export function buildBanks(rings: BankRing[], L: RiverBanksLook): RenewalBuffers {
  const B = acc(), prof = bankProfile(L), lift = 0.05;
  for (const ring of rings) {
    const r = ring.coords;
    if (r.length < 3) continue;
    const ccw = ringArea(r) > 0;
    // Outside of a CCW ring is right of travel; of a CW ring, left. Holes: the land is inside.
    const land = (ccw ? 1 : -1) * (ring.hole ? -1 : 1);
    const nv = mitres(r, land);
    let along = 0;
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length, p = r[i], q = r[j];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.05 || ring.keep?.[i] === false) { along += len; continue; }
      const z0 = (ring.z?.[i] ?? 0) + lift, z1 = (ring.z?.[j] ?? 0) + lift;
      const at = (s: 0 | 1, d: number, h: number) => {
        const o = s === 0 ? p : q, n = nv[s === 0 ? i : j];
        return [o[0] + n[0] * d, o[1] + n[1] * d, (s === 0 ? z0 : z1) + h, s === 0 ? along : along + len, d + h];
      };
      const sn = [(q[1] - p[1]) / len * land, -(q[0] - p[0]) / len * land]; // the segment's land normal
      for (let k = 0; k < prof.length - 1; k++) {
        const [d0, h0] = prof[k], [d1, h1] = prof[k + 1];
        if (d0 === d1) {
          // A riser: vertical stone, facing the water.
          quad(B, [at(0, d0, h0), at(0, d0, h1), at(1, d0, h0), at(1, d0, h1)], [-sn[0], -sn[1], 0], KIND.stone, ring.seed);
        } else {
          // A tread (flat) or the back slope: grass. The slope's normal leans away from the water.
          const dh = h1 - h0, dd = d1 - d0, l = Math.hypot(dh, dd);
          const nz = dd / l, nh = -dh / l;
          quad(B, [at(0, d0, h0), at(0, d1, h1), at(1, d0, h0), at(1, d1, h1)], [sn[0] * nh, sn[1] * nh, nz], KIND.grass, ring.seed);
        }
      }
      // Reeds in clumps on the lowest tread, by 6 m cells along the bank (deterministic).
      if (L.reeds > 0) {
        const d = 0.6, h = prof[1][1];
        const c0 = Math.floor(along / 6), c1 = Math.floor((along + len) / 6);
        for (let c = c0; c <= c1; c++) {
          if (hash01(c, ring.seed * 97) >= L.reedShare) continue;
          const a = Math.max(along, c * 6), b2 = Math.min(along + len, (c + 1) * 6);
          if (b2 - a < 0.2) continue;
          const t0 = (a - along) / len, t1 = (b2 - along) / len;
          const lerp = (t: number, up: number) => {
            const A = at(0, d, h), Bq = at(1, d, h);
            return [A[0] + (Bq[0] - A[0]) * t, A[1] + (Bq[1] - A[1]) * t, A[2] + (Bq[2] - A[2]) * t + up, a + (b2 - a) * ((t - t0) / Math.max(t1 - t0, 1e-6)), up];
          };
          quad(B, [lerp(t0, 0), lerp(t0, L.reeds), lerp(t1, 0), lerp(t1, L.reeds)], [-sn[0], -sn[1], 0], KIND.blades, ring.seed);
        }
      }
      along += len;
    }
  }
  return pack(B);
}

/** The planted stretches [from, to] (metres along) of one kerb of a line `length` metres long. */
export function gardenRuns(length: number, seed: number, L: Pick<RainGardensLook, 'period' | 'length' | 'share'>): [number, number][] {
  const out: [number, number][] = [];
  for (let c = 0; c * L.period < length; c++) {
    if (hash01(c, seed * 131) >= L.share) continue;
    const a = c * L.period + 1.5 + 2 * hash01(c, seed * 7);
    const b = Math.min(a + L.length * (1 + 0.4 * hash01(c, seed * 13)), (c + 1) * L.period - 0.5, length - 1);
    if (b - a > 2) out.push([a, b]);
  }
  return out;
}

export interface GardenLine { coords: [number, number][]; z?: number[]; width: number; seed: number }

/** The rain gardens along the kerbs of street lines (as W6 lays them: carriageway `width`, the kerb at its edge,
 *  SURFACE_LIFT `lift` over the ground). Each bed: its top, its face to the street, and a band of tall plants. */
export function buildGardens(lines: GardenLine[], L: RainGardensLook, lift = 0.12): RenewalBuffers {
  const B = acc();
  for (const line of lines) {
    const c = line.coords, hw = line.width / 2;
    if (hw < 3 || c.length < 2) continue;
    const lens: number[] = [];
    let total = 0;
    for (let i = 0; i < c.length - 1; i++) { const l = Math.hypot(c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1]); lens.push(l); total += l; }
    for (const side of [-1, 1]) {
      const runs = gardenRuns(total, line.seed + (side > 0 ? 0.5 : 0), L);
      if (!runs.length) continue;
      const inner = side * (hw - L.width), outer = side * (hw - 0.04), mid = side * (hw - L.width / 2);
      let along = 0;
      for (let i = 0; i < c.length - 1; i++) {
        const len = lens[i];
        if (len < 0.05) continue;
        const [x0, y0] = c[i], [x1, y1] = c[i + 1];
        const tx = (x1 - x0) / len, ty = (y1 - y0) / len, nx = -ty, ny = tx;
        const za = (line.z?.[i] ?? 0) + lift, zb = (line.z?.[i + 1] ?? 0) + lift;
        for (const [ra, rb] of runs) {
          const a = Math.max(ra, along), b = Math.min(rb, along + len);
          if (b - a < 0.05) continue;
          const pt = (u: number, off: number, up: number) => {
            const t = (u - along) / len;
            return [x0 + tx * (u - along) + nx * off, y0 + ty * (u - along) + ny * off, za + (zb - za) * t + up, u, Math.abs(off) - (hw - L.width)];
          };
          const h = L.height;
          quad(B, [pt(a, inner, h), pt(a, outer, h), pt(b, inner, h), pt(b, outer, h)], [0, 0, 1], KIND.bed, line.seed);
          // The bed's face to the street (its own low edge of stones, not a second kerb).
          quad(B, [pt(a, inner, 0), pt(a, inner, h), pt(b, inner, 0), pt(b, inner, h)], [-side * nx, -side * ny, 0], KIND.stone, line.seed);
          if (L.plants > 0) {
            const P = (u: number, up: number) => { const v = pt(u, mid, h + up); v[4] = up; return v; };
            quad(B, [P(a + 0.3, 0), P(a + 0.3, L.plants), P(Math.max(a + 0.3, b - 0.3), 0), P(Math.max(a + 0.3, b - 0.3), L.plants)], [-side * nx, -side * ny, 0], KIND.blades, line.seed);
          }
        }
        along += len;
      }
    }
  }
  return pack(B);
}
