// Growing an ez-tree variant as plain arrays, the same code on the main thread and in a worker
// (three/trees/grow-worker.ts), so the geometry is the same either way. The preset made lighter for a city of
// hundreds of trees, grown from a fixed seed, turned z up and brought to a height of 1 (its foot at 0).
import * as THREE from 'three';
import { Tree } from '../../vendor/ez-tree/index.js';
import ashSmall from '../../vendor/ez-tree/presets/ash_small.json';
import ashMedium from '../../vendor/ez-tree/presets/ash_medium.json';
import aspenMedium from '../../vendor/ez-tree/presets/aspen_medium.json';
import oakSmall from '../../vendor/ez-tree/presets/oak_small.json';
import oakMedium from '../../vendor/ez-tree/presets/oak_medium.json';
import { SPECIES_NAMES, speciesPreset } from './species';
import { GENERIC_TREE, shapePreset } from '../tree-species';

const BASE_PRESETS: Record<string, unknown> = { ash_small: ashSmall, ash_medium: ashMedium, aspen_medium: aspenMedium, oak_small: oakSmall, oak_medium: oakMedium };
/** The vendored presets, the Cluj species (three/tree-species.ts) and the generic tree, by name. */
export const PRESETS: Record<string, unknown> = { ...BASE_PRESETS, ...Object.fromEntries(SPECIES_NAMES.map((n) => [n, speciesPreset(n, BASE_PRESETS)])), [GENERIC_TREE.name]: shapePreset(GENERIC_TREE.shape, BASE_PRESETS) };

type Preset = { seed: number; branch: { sections: Record<string, number>; segments: Record<string, number> }; leaves: { count: number; size: number; billboard: string } };
/** The preset made lighter for a city of hundreds of trees. */
export function litePreset(name: string, seed: number): Preset {
  const p = JSON.parse(JSON.stringify(PRESETS[name] ?? PRESETS.oak_small)) as Preset;
  p.seed = (p.seed + seed * 7919) % 65536;
  for (const k of Object.keys(p.branch.sections)) p.branch.sections[k] = k === '0' ? Math.max(4, Math.ceil(p.branch.sections[k] * 0.5)) : Math.min(k === '1' ? 4 : 2, Math.max(2, Math.ceil(p.branch.sections[k] * 0.5)));
  for (const k of Object.keys(p.branch.segments)) p.branch.segments[k] = Math.max(3, Math.min(k === '0' ? 5 : 3, p.branch.segments[k]));
  p.leaves.count = Math.max(4, Math.round(p.leaves.count * 0.6));
  p.leaves.size *= 1.3;
  p.leaves.billboard = 'single';
  return p;
}
/** Realism: the preset as its author made it (the leaves as two crossed cards), only the seed from ours; the
 *  near trees of a step that asks `detail: 'full'`. */
export function fullPreset(name: string, seed: number): Preset {
  const p = JSON.parse(JSON.stringify(PRESETS[name] ?? PRESETS.oak_small)) as Preset;
  p.seed = (p.seed + seed * 7919) % 65536;
  p.leaves.billboard = 'double';
  // the branches capped (the same tree, rounder limbs cost the most and show least): ~5-10 thousand triangles a tree
  const capS = [10, 6, 4, 2], capG = [8, 5, 4, 3];
  for (const k of Object.keys(p.branch.sections)) p.branch.sections[k] = Math.min(capS[+k] ?? 2, p.branch.sections[k]);
  for (const k of Object.keys(p.branch.segments)) p.branch.segments[k] = Math.min(capG[+k] ?? 3, p.branch.segments[k]);
  return p;
}
export type Detail = 'lite' | 'full';

/** One geometry's arrays (what crosses to and from the worker, transferable). */
export interface GeoArrays { position: Float32Array; normal: Float32Array | null; uv: Float32Array | null; index: Uint32Array | Uint16Array | null; ao?: Float32Array | null }
export interface GrownArrays { bark: GeoArrays; leaves: GeoArrays }

const arraysOf = (g: THREE.BufferGeometry): GeoArrays => ({
  position: g.getAttribute('position').array as Float32Array,
  normal: (g.getAttribute('normal')?.array as Float32Array | undefined) ?? null,
  uv: (g.getAttribute('uv')?.array as Float32Array | undefined) ?? null,
  index: (g.index?.array as Uint32Array | Uint16Array | undefined) ?? null,
});

/** Realism, after slop-newyork (D3, trees.js:652-683, MIT): the leaf cards' normals bent out from
 *  the crown's middle and up to the sky (0.72 out of the crown's ellipsoid, 0.22 up, 0.28 the card's own face), so a
 *  crown shades as one volume (lit side, shadow side) instead of a cloud of flat cards; and a per-vertex occlusion
 *  `ao` (0.4 in the crown's heart and low under it, 1 on its skin), the light the outer leaves take from the inner
 *  ones. In place on z-up arrays. */
export function crownNormals(leaves: GeoArrays): void {
  const p = leaves.position, n = leaves.normal, cnt = p.length / 3;
  if (!cnt) return;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < cnt; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, rx = Math.max(1e-3, (x1 - x0) / 2), ry = Math.max(1e-3, (y1 - y0) / 2), rz = Math.max(1e-3, (z1 - z0) / 2);
  const out = n ?? new Float32Array(p.length), ao = new Float32Array(cnt);
  for (let i = 0; i < cnt; i++) {
    const dx = (p[i * 3] - cx) / rx, dy = (p[i * 3 + 1] - cy) / ry, dz = (p[i * 3 + 2] - cz) / rz, d = Math.hypot(dx, dy, dz) || 1;
    let fx = n ? n[i * 3] : 0, fy = n ? n[i * 3 + 1] : 0, fz = n ? n[i * 3 + 2] : 1;
    // the card's face turned to the outside (a card's back is the same leaf)
    if (fx * dx + fy * dy + fz * dz < 0) { fx = -fx; fy = -fy; fz = -fz; }
    const ox = (0.72 * dx) / d + 0.28 * fx, oy = (0.72 * dy) / d + 0.28 * fy, oz = (0.72 * dz) / d + 0.22 + 0.28 * fz, l = Math.hypot(ox, oy, oz) || 1;
    out[i * 3] = ox / l; out[i * 3 + 1] = oy / l; out[i * 3 + 2] = oz / l;
    const skin = Math.min(1, d), under = Math.max(0, Math.min(1, 0.5 + 0.5 * dz));
    ao[i] = 0.4 + 0.6 * Math.min(1, skin * skin * (0.75 + 0.25 * under) + 0.1);
  }
  leaves.normal = out; leaves.ao = ao;
}

/** A variant's two geometries as arrays, z up, foot at 0, top at 1 (`full`: the preset as made, else lighter). */
export function growArrays(name: string, seed: number, detail: Detail = 'lite'): GrownArrays {
  const t = new Tree();
  t.loadFromJson(detail === 'full' ? fullPreset(name, seed) : litePreset(name, seed));
  const bark = t.branchesMesh.geometry, leaves = t.leavesMesh.geometry;
  (t.branchesMesh.material as THREE.Material).dispose(); (t.leavesMesh.material as THREE.Material).dispose();
  bark.computeBoundingBox(); leaves.computeBoundingBox();
  const top = Math.max(bark.boundingBox!.max.y, leaves.boundingBox!.max.y), k = 1 / top;
  for (const g of [bark, leaves]) g.rotateX(Math.PI / 2).scale(k, k, k);
  const la = arraysOf(leaves);
  crownNormals(la);
  return { bark: arraysOf(bark), leaves: la };
}

/** The arrays as a geometry again (its bounds computed). */
export function toGeometry(a: GeoArrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  if (a.normal) g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  if (a.uv) g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  if (a.index) g.setIndex(new THREE.BufferAttribute(a.index, 1));
  if (a.ao) g.setAttribute('aAo', new THREE.BufferAttribute(a.ao, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** The buffers to transfer (not copy) with a message. */
export const transferables = (a: GrownArrays): ArrayBuffer[] => [a.bark, a.leaves].flatMap((g) => [g.position, g.normal, g.uv, g.index, g.ao].filter((x): x is NonNullable<typeof x> => !!x).map((x) => x.buffer as ArrayBuffer));
