// Small trees on the roof gardens ("pe acoperisuri acolo unde e verde sa avem multi copaci mici").
// Shrubs and low trees, 1.5-3 m, dense, with gaps and paths, only on the green of a flagged roof (fx.roofGarden): the
// same 2.5 m beds and the same solar blocks as the volumes' shader (three/volumes-layer.ts), read in the same roof
// frame (core/facade-real.ts buildingFrame, from the whole building, so a tile edge cuts nothing). None on a solar
// block, none on the walkways between the ~12 m blocks (the paths), none closer than 1 m to the roof's edge, the crown
// inside too. Illustrative, as the gardens, under their label. Pure: the same roof gives the same trees.
import { roofBlocks, roofUv, type RoofFrame } from './facade-real';

const f = Math.fround;
const fract = (x: number) => f(x - Math.floor(x));
/** The shaders' hh (city-shaders.ts), in float32 steps so a bed or a block falls on the same side as on the GPU. */
export function hh(px: number, py: number): number {
  const a = fract(f(f(px) * f(0.1031))), b = fract(f(f(py) * f(0.1031))), c = a;
  const d = f(f(f(a * f(b + f(33.33))) + f(b * f(c + f(33.33)))) + f(c * f(a + f(33.33))));
  const x = f(a + d), y = f(b + d), z = f(c + d);
  return fract(f(f(x + y) * z));
}

export interface RoofTreeLook { cover: number; solar: number; density: number; edge: number }
export interface RoofTree { x: number; y: number; h: number; r: number; tone: number }

/** Whether the roof point (its uv in the frame) is the garden's: off the solar blocks, off the walkways (1.2 m wide,
 *  at the blocks' joints: the paths). Twin of the shader's `cover` and `solarBlock`. */
export function gardenAt(u: number, v: number, blk: [number, number], seed: number, look: Pick<RoofTreeLook, 'cover' | 'solar'>): boolean {
  // The whole roof off the solar blocks is the garden (the beds' hash now only
  // shades the lawn); a cover of 0 leaves the roof bare
  if (!(look.cover > 0)) return false;
  if (look.solar > 0) {
    const share = Math.min(1, Math.max(0, look.solar * (0.8 + 0.4 * hh(f(seed * 13), 5.9))));
    if (share >= hh(f(f(Math.floor(u / blk[0]) * f(1.7)) + f(seed * 5.3)), f(f(Math.floor(v / blk[1]) * f(1.7)) + f(seed * 5.3)))) return false;
  }
  const joint = (s: number, size: number) => { const m = ((s % size) + size) % size; return Math.min(m, size - m) < 0.6 + 0.4; };
  return !(joint(u, blk[0]) || joint(v, blk[1]));
}

const segDist = (px: number, py: number, a: [number, number], b: [number, number]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
};
/** Inside the outer ring and outside its holes (even-odd over all rings). */
function inside(px: number, py: number, rings: [number, number][][]): boolean {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length - 1; j = i++) {
    if ((r[i][1] > py) !== (r[j][1] > py) && px < ((r[j][0] - r[i][0]) * (py - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}

/** The trees of one roof (rings in local metres, the outer first; `cuts` the tile clip edges, no edge of the roof).
 *  Per 2.5 m bed up to two trees, jittered, a share left out (the gaps); each kept only when its crown's four sides
 *  are the garden's too and its trunk lies `edge` metres plus its crown inside the roof's edge. */
export function roofTrees(rings: [number, number][][], frame: RoofFrame, seed: number, look: RoofTreeLook, cuts?: boolean[][], max = 4000, radius = Infinity): RoofTree[] {
  const out: RoofTree[] = [];
  if (!rings[0] || rings[0].length < 4 || !(frame.size[0] > 2 * look.edge) || !(frame.size[1] > 2 * look.edge) || look.density <= 0) return out;
  const blk = roofBlocks(frame.size);
  const c = Math.cos(frame.angle), s = Math.sin(frame.angle);
  const toXY = (u: number, v: number): [number, number] => [frame.origin[0] + u * c - v * s, frame.origin[1] + u * s + v * c];
  const nu = Math.ceil(frame.size[0] / 2.5), nv = Math.ceil(frame.size[1] / 2.5);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    for (let k = 0; k < 2; k++) {
      if (out.length >= max) return out;
      // in groves: ~7.5 m patches of trees, the clearings between them left to the shrubs and the carpet
      if (hh(Math.floor(i / 3) * 2.17 + seed * 31, Math.floor(j / 3) * 1.37 + seed * 29) > 0.5 * look.density) continue;
      const h0 = hh(i * 1.31 + k * 7.7 + seed * 19, j * 0.77 + seed * 23);
      if (h0 > 0.9 * look.density) continue; // the gaps
      const u = (i + 0.2 + 0.6 * hh(i + k * 3.1 + seed * 7, j * 1.9 + 4.2)) * 2.5, v = (j + 0.2 + 0.6 * hh(i * 2.3 + 1.1, j + k * 5.3 + seed * 11)) * 2.5;
      // Small trees 2.5-4 m with wider crowns (0.4 of the height)
      const h = ROOF_TREE.minH + (ROOF_TREE.maxH - ROOF_TREE.minH) * hh(i * 0.37 + k, j * 0.53 + seed * 3.7), r = ROOF_TREE.crown * h;
      if (!gardenAt(u, v, blk, seed, look) || !gardenAt(u - r, v, blk, seed, look) || !gardenAt(u + r, v, blk, seed, look) || !gardenAt(u, v - r, blk, seed, look) || !gardenAt(u, v + r, blk, seed, look)) continue;
      const [x, y] = toXY(u, v);
      if (Math.hypot(x, y) > radius || !inside(x, y, rings)) continue;
      let near = Infinity;
      rings.forEach((ring, ri) => { for (let e = 0; e < ring.length - 1; e++) if (!cuts?.[ri]?.[e]) near = Math.min(near, segDist(x, y, ring[e], ring[e + 1])); });
      if (near < look.edge + r) continue;
      out.push({ x, y, h, r, tone: hh(u * 3.1, v * 2.7 + seed) });
    }
  }
  return out;
}

/** One plant of the understorey: 1 a bush (1-1.5 m), 2 a sedum or grass tuft (0.3-0.5 m). */
export interface RoofPlant { kind: 1 | 2; x: number; y: number; h: number; r: number; tone: number }
/** The understorey's caps: only within `radius` metres of the view's
 *  centre (the local origin), at most `shrubs` and `tufts` in all (the caller counts across roofs). */
export const UNDERSTOREY = { radius: 180, shrubs: 4000, tufts: 6000, shrubCell: 2.2, tuftCell: 1.4 };
/** The roof trees' sizes: 2.5-4 m, the crown's radius a share of the height. */
export const ROOF_TREE = { minH: 3.5, maxH: 5.5, crown: 0.45, nearRadius: 450 }; // "mai mare si mai verde" again

/** The build's gates by the map's zoom `z` and fx.roofGarden.treesFromZoom `tf`. The trees keep their
 *  cap but under zoom 17 only within ROOF_TREE.nearRadius of the view's centre; the understorey is built only from
 *  zoom max(16, tf + 1.5) (a flight out over the city builds none). */
export function roofPlantBuild(z: number, tf: number): { treeRadius: number; understorey: boolean } {
  return { treeRadius: z < 17 ? ROOF_TREE.nearRadius : Infinity, understorey: z >= Math.max(16, tf + 1.5) };
}
/** Which of the roof's instanced meshes draw at zoom `z` (lod: 'near' / 'far' a tree's level, 'shrub', 'tuft'): the
 *  trees from tf (far cards) and tf + 1 (near), the shrubs from tf + 2, the carpet's tufts from tf + 3. */
export function roofPlantShown(lod: string, z: number, tf: number, farZoom = 1): boolean {
  if (z < tf) return false;
  if (lod === 'shrub') return z >= tf + 2;
  if (lod === 'tuft') return z >= tf + 3;
  return (lod === 'near') === (z >= tf + farZoom);
}

/** The shrubs and the tufts of one roof: per cell one jittered plant, a share left out, on the garden only (off the
 *  solar blocks and the paths), `edge` metres plus its spread inside the roof's edge, within the radius. Pure. */
export function roofUnderstorey(rings: [number, number][][], frame: RoofFrame, seed: number, look: RoofTreeLook, cuts: boolean[][] | undefined, max: { shrubs: number; tufts: number }, radius = UNDERSTOREY.radius): RoofPlant[] {
  const out: RoofPlant[] = [];
  if (!rings[0] || rings[0].length < 4 || look.density <= 0 || !(frame.size[0] > 2 * look.edge) || !(frame.size[1] > 2 * look.edge)) return out;
  const blk = roofBlocks(frame.size);
  const c = Math.cos(frame.angle), s = Math.sin(frame.angle);
  const counts = { 1: 0, 2: 0 };
  for (const kind of [1, 2] as const) {
    const cell = kind === 1 ? UNDERSTOREY.shrubCell : UNDERSTOREY.tuftCell, cap = kind === 1 ? max.shrubs : max.tufts;
    const nu = Math.ceil(frame.size[0] / cell), nv = Math.ceil(frame.size[1] / cell);
    for (let i = 0; i < nu && counts[kind] < cap; i++) for (let j = 0; j < nv && counts[kind] < cap; j++) {
      if (hh(i * 1.13 + kind * 3.3 + seed * 17, j * 0.91 + seed * 13) > (kind === 1 ? 0.55 : 0.92) * look.density) continue;
      const u = (i + 0.15 + 0.7 * hh(i * 2.9 + kind, j * 1.7 + seed * 5)) * cell, v = (j + 0.15 + 0.7 * hh(i * 1.9 + 3.1, j * 2.3 + kind + seed * 7)) * cell;
      const x = frame.origin[0] + u * c - v * s, y = frame.origin[1] + u * s + v * c;
      if (Math.hypot(x, y) > radius) continue;
      const t = hh(u * 2.3 + kind, v * 1.9 + seed);
      // The bushes 1-1.5 m, the carpet's tufts 0.3-0.5 m and wider
      const h = kind === 1 ? 1 + 0.5 * t : 0.3 + 0.2 * t, r = kind === 1 ? 0.45 * h + 0.2 : 0.5 + 0.25 * t;
      if (!gardenAt(u, v, blk, seed, look) || !inside(x, y, rings)) continue;
      let near = Infinity;
      rings.forEach((ring, ri) => { for (let e = 0; e < ring.length - 1; e++) if (!cuts?.[ri]?.[e]) near = Math.min(near, segDist(x, y, ring[e], ring[e + 1])); });
      if (near < look.edge + r) continue;
      out.push({ kind, x, y, h, r, tone: hh(u * 3.7, v * 2.1 + seed + kind) });
      counts[kind]++;
    }
  }
  return out;
}

/** Twin check for the tests: a tree's uv on the roof (from its local metres). */
export const treeUv = (frame: RoofFrame, t: RoofTree) => roofUv(frame, t.x, t.y);

/** The colour of a roof tree's crown by its tone ("verde mai deschis", then "mai verde"): a light
 *  saturated green from #5fa84a to #9ccf5a, the park lawn's, written raw (sRGB) into the instance colour (the shader
 *  does no colour conversion, its output is the canvas's). */
export function roofTreeGreen(tone: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, tone));
  return [0x6c / 255 + ((0xa8 - 0x6c) / 255) * t, 0xc0 / 255 + ((0xe0 - 0xc0) / 255) * t, 0x4a / 255 + ((0x5a - 0x4a) / 255) * t]; // 21:20: greener, #6cc04a .. #a8e05a
}
