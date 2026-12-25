// The closest level of detail, fx.realismMax, for the last close-up of a descent. A look
// on OUR data (the footprints, heights, levels, materials and streets stay the data's), written in GLSL for this
// project's layers after published MIT sources, each named where its formula stands and in THIRD_PARTY.md:
// - the walls' relief from screen derivatives (brick domes, sills, band courses, window units), the puddles that grow
//   with the wetness, the sealed cracks ("tar snakes"), the oil drips and the gum on the flags: after
//   slop-newyork (MIT), js/tsl-materials.js bumpNormal, roadPuddleField, roadWetMasks, roadTarSnakes,
//   voronoiBorder, the oil drips and the gum of createRoadMaterial / createSidewalkMaterial;
// Third-party code: see THIRD_PARTY.md.

export interface RealismMaxLook {
  enabled: boolean;
  /** The walls' relief (bricks, mortar, sills, band courses, joints) as a perturbed normal, 0..2; 1 = the heights in metres. */
  relief: number;
  /** The plaster's grain on the walls that are neither brick, stone nor glass, 0..1. */
  plaster: number;
  /** The splash-back band at the foot of a wall (darker, a little green), 0..1. */
  splash: number;
  /** The rain streaks under the sills and down from the eaves on the plastered walls, 0..1. */
  streaks: number;
  /** The ground's wetness: 0 = bone dry, 1 = right after a downpour (damp stains first, then pools). */
  wetness: number;
  /** 'manual': the wetness above, a look. 'real': only while the place's weather snapshot (Open-Meteo) says the
   *  ground is wet at the clock's hour (rain in that hour: the wetness above; in the hours after it: a share of it);
   *  dry otherwise, and dry where there is no snapshot or the hour is outside it (no rain is invented). */
  wetSource: 'manual' | 'real';
  /** The sealed cracks on the asphalt, 0..1. */
  tar: number;
  /** The oil drips on the asphalt, 0..1. */
  oil: number;
  /** The gum on the footway's flags: the share of his density (New York's), 0..1. */
  gum: number;
}
export const REALISM_MAX: RealismMaxLook = { enabled: false, relief: 1, plaster: 1, splash: 0.6, streaks: 0.7, wetness: 0, wetSource: 'manual', tar: 1, oil: 1, gum: 0.35 };

/** What the layers draw: every strength 0 while the level is off. */
export function realismMaxValues(look: Partial<RealismMaxLook> | undefined): Omit<RealismMaxLook, 'enabled' | 'wetSource'> {
  const l = { ...REALISM_MAX, ...look };
  const on = l.enabled ? 1 : 0;
  const k = (v: number, max = 1) => (Number.isFinite(v) ? Math.max(0, Math.min(max, v)) * on : 0);
  return { relief: k(l.relief, 2), plaster: k(l.plaster), splash: k(l.splash), streaks: k(l.streaks), wetness: k(l.wetness), tar: k(l.tar), oil: k(l.oil), gum: k(l.gum) };
}

/** The ground's wetness as drawn, 0..1: the look's own, or with wetSource 'real' the look's while it rains at the
 *  clock's hour, `RMAX.afterRain` of it in the hours the streets stay wet after it (core/real-clouds.ts weatherAt), 0
 *  otherwise and without weather. */
export function groundWetness(look: Partial<RealismMaxLook> | undefined, weather: { wet: boolean; rainMm: number } | null | undefined): number {
  const v = realismMaxValues(look).wetness;
  if ((look?.wetSource ?? REALISM_MAX.wetSource) !== 'real') return v;
  if (!weather?.wet) return 0;
  return weather.rainMm >= RMAX.rainMm ? v : v * RMAX.afterRain;
}

/** The fixed numbers of the sources, shared by the GLSL (interpolated into it) and the tests. */
export const RMAX = {
  // slop-newyork, the masonry's normalNode: heights in metres
  brickDome: 0.0045, brickEdge: 0.018, brickGone: [0.006, 0.012] as const,
  sill: 0.016, belt: 0.022, coping: 0.024, louver: 0.012, louverGone: [0.012, 0.025] as const,
  reliefFar: [16, 150] as const, reliefCell: [0.03, 0.1] as const,
  // ours, the same way: a recessed joint on the data's own brick, stone and panels
  joint: 0.004,
  // Density 0.5 remapped from 0..1 to 10..0.5, the grain's size and depth (ours, metres)
  plasterPower: 5.25, plasterPerMetre: 42, plasterDepth: 0.0035, plasterGone: [0.004, 0.012] as const,
  splashHeight: 0.55, splashFine: 0.5, splashMacro: 0.3, splashDark: 0.5, splashGreen: [0.78, 0.9, 0.62] as const, splashGreenAt: [0.4, 0.7] as const, splashGreenMix: 0.7,
  streakDark: 0.24, streakTop: 2.5, streakSill: 0.9,
  // slop-newyork, roadWetMasks and the road's and the sidewalk's channels
  wetLevel: [0.86, 0.56] as const, wetFrom: 0.1, wetSpan: 0.55, dampBelow: [0.09, 0.015] as const, poolEdge: 0.022, poolFrom: [0.1, 0.22] as const, filmFrom: [0.2, 0.8] as const,
  dampDark: 0.72, poolDark: 0.6, filmDark: 0.8, walkDrainage: 0.06,
  tarCell: 2.4, tarDark: 0.62, tarGloss: 0.38, tarGone: [0.12, 0.06] as const,
  oilCell: 2.5, oilShare: 0.66, oilDark: 0.45, oilGloss: 0.18,
  gumCell: 0.32, gumNew: '#34332f', gumOld: '#77756f', gumGone: [0.04, 0.015] as const,
  /** Ours: rain from this many mm in the hour is rain (core/real-clouds.ts RAIN_MM); the share of the wetness left
   *  in the hours after it. */
  rainMm: 0.1, afterRain: 0.6,
  /** The world's wrap for the ground's noise (m): the layers are built around the camera, the pattern stays put. */
  wrap: 1024,
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** GLSL's smoothstep, either way round (edge0 > edge1 falls). */
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
const fract = (v: number) => v - Math.floor(v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** His hash and value noise (js/tsl-materials.js hash2D, noise2D), as the shader's rmHash / rmNoise. */
export function hash2D(x: number, y: number): number { return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453); }
export function noise2D(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return mix(mix(hash2D(ix, iy), hash2D(ix + 1, iy), ux), mix(hash2D(ix, iy + 1), hash2D(ix + 1, iy + 1), ux), uy);
}

/** The puddle field at a point of the ground (metres): the highest values are the lowest-lying spots. His
 *  roadPuddleField without the pool he placed by hand at the player's start. */
export function puddleField(x: number, y: number): number {
  return noise2D(x * 0.095, y * 0.075) * 0.52 + noise2D(x * 0.25 + 19.4, y * 0.22 + 11.8) * 0.34 + noise2D(x * 0.68 - 7.3, y * 0.68 + 29.1) * 0.14;
}
/** The footway's field (it drains better: `RMAX.walkDrainage` raises its water line). */
export function walkField(x: number, y: number): number {
  return noise2D(x * 0.14 + 7.4, y * 0.14 - 13.1) * 0.65 + noise2D(x * 0.38, y * 0.38) * 0.35;
}

/** His roadWetMasks: over a puddle field and a wetness 0..1, the damp stains, the standing water (none on a dry
 *  day) and the wet film over everything. Water collects in the field's highest spots first, so the pools appear,
 *  grow and merge as the wetness rises. */
export function wetMasks(field: number, wetness: number, drainage = 0): { damp: number; puddle: number; film: number } {
  const w = clamp01(wetness);
  const level = mix(RMAX.wetLevel[0], RMAX.wetLevel[1], clamp01((w - RMAX.wetFrom) / RMAX.wetSpan)) + drainage;
  return {
    damp: smoothstep(level - RMAX.dampBelow[0], level - RMAX.dampBelow[1], field),
    puddle: smoothstep(level, level + RMAX.poolEdge, field) * smoothstep(RMAX.poolFrom[0], RMAX.poolFrom[1], w),
    film: smoothstep(RMAX.filmFrom[0], RMAX.filmFrom[1], w),
  };
}
/** How much the water darkens the surface (the pores filled): 1 = dry. */
export function wetDarkening(m: { damp: number; puddle: number; film: number }): number {
  return mix(mix(1, RMAX.dampDark, m.damp), RMAX.poolDark, m.puddle) * mix(1, RMAX.filmDark, m.film);
}
/** The roughness under the water, from the dry one: the film takes the edge off, the damp stains are satin, a pool
 *  is a mirror (his 0.9 -> 0.68 -> 0.4 -> 0.1, kept as shares of the dry value). */
export function wetRoughness(dry: number, m: { damp: number; puddle: number; film: number }): number {
  const filmed = mix(dry, dry * (0.68 / 0.9), m.film * 0.7);
  return mix(mix(filmed, dry * (0.4 / 0.9), m.damp * 0.85), 0.1, m.puddle);
}
/** How much of the sky a wet ground mirrors at a view `cosUp` (the view's z, 1 = straight down): water's Fresnel
 *  (F0 0.02) on the pools (fully), the damp stains (partly) and the film (barely). */
export function wetMirror(cosUp: number, m: { damp: number; puddle: number; film: number }): number {
  const fres = Math.pow(1 - clamp01(cosUp), 5) * 0.98 + 0.02;
  return Math.max(0, Math.min(0.85, fres * 1.6)) * Math.max(m.puddle, m.damp * 0.35, m.film * 0.15);
}

/** The distance from p to the nearest border of its jittered 3x3 Voronoi cell, in cell units (his voronoiBorder). */
export function voronoiBorder(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  let f1 = 8, f2 = 8;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const sx = i + hash2D(ix + i, iy + j) * 0.8 + 0.1, sy = j + hash2D(ix + i + 37.1, iy + j + 11.7) * 0.8 + 0.1;
    const d = Math.hypot(fx - sx, fy - sy);
    f2 = Math.min(f2, Math.max(f1, d));
    f1 = Math.min(f1, d);
  }
  return (f2 - f1) * 0.5;
}

/** The sealed cracks at a point of the asphalt, `px` metres a pixel: 3 to 5 cm bands on the borders of ~2.4 m cells,
 *  only across the sealed stretches, broken into runs; never thinner than 0.6 px (their darkness compensated), gone
 *  before they shrink under a pixel (his roadTarSnakes). 0..1. */
export function tarSnake(x: number, y: number, px: number): number {
  const zone = smoothstep(0.3, 0.48, noise2D(x * 0.03 + 17, y * 0.03 + 17));
  if (zone <= 0.001 || px >= RMAX.tarGone[0]) return 0;
  const wx = (noise2D(x * 0.9, y * 0.9) - 0.5) * 0.6, wy = (noise2D(x * 0.9 + 31, y * 0.9 + 31) - 0.5) * 0.6;
  const border = voronoiBorder(x / RMAX.tarCell + wx, y / RMAX.tarCell + wy) * RMAX.tarCell;
  const keep = smoothstep(0.38, 0.5, noise2D(x * 0.6 + 5, y * 0.6 + 5));
  const width = noise2D(x * 1.7 + 9, y * 1.7 + 9) * 0.012 + 0.014;
  const eff = Math.max(width, px * 0.6);
  return (1 - smoothstep(eff, eff + px, border)) * (width / eff) * zone * keep * smoothstep(RMAX.tarGone[0], RMAX.tarGone[1], px);
}

/** The plaster's grain as a height 0..1 from a noise 0..1: mostly flat, with sparse sharp bumps. */
export function plasterHeight(noise01: number, power: number = RMAX.plasterPower): number {
  return Math.pow(Math.abs(noise01 * 2 - 1), power);
}

/** The splash-back at the foot of a wall, 0..1 at `y` metres above the ground: rain throws the street's dirt up
 *  the wall; the band's top wanders with two noises (0..1). */
export function splashBand(y: number, fine = 0.5, macro = 0.5): number {
  const h = RMAX.splashHeight + (fine - 0.5) * RMAX.splashFine + (macro - 0.5) * RMAX.splashMacro;
  return 1 - smoothstep(0, h, y);
}

type V3 = [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The normal of a surface with a small height on it, from the screen derivatives of the position and of the
 *  height (Mikkelsen's surface gradient bump mapping, as his bumpNormal): the shader's rmBump. `n` unit. */
export function bumpNormal(n: V3, dpdx: V3, dpdy: V3, dhdx: number, dhdy: number): V3 {
  const r1 = cross(dpdy, n), r2 = cross(n, dpdx);
  const det = dot(dpdx, r1);
  const s = Math.sign(det);
  const g: V3 = [s * (dhdx * r1[0] + dhdy * r2[0]), s * (dhdx * r1[1] + dhdy * r2[1]), s * (dhdx * r1[2] + dhdy * r2[2])];
  const v: V3 = [Math.abs(det) * n[0] - g[0], Math.abs(det) * n[1] - g[1], Math.abs(det) * n[2] - g[2]];
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

/** The relief's fade: full near, gone by 150 m and once a facade cell is a few pixels (its steps would sparkle). */
export function reliefFade(distance: number, cellPerPixel: number): number {
  return (1 - smoothstep(RMAX.reliefFar[0], RMAX.reliefFar[1], distance)) * (1 - smoothstep(RMAX.reliefCell[0], RMAX.reliefCell[1], cellPerPixel));
}

/** The ground noise's origin for a layer built around (lng, lat): the layer's local metres plus this are the same
 *  ground coordinates wherever the layer was built (the scale of a degree of longitude fixed per tenth of a degree
 *  of latitude), wrapped so the shader's hashes keep their precision. */
export function groundOrigin(lng: number, lat: number, wrap: number = RMAX.wrap): [number, number] {
  const k = 111320 * Math.cos((Math.round(lat * 10) / 10) * Math.PI / 180);
  const mod = (v: number) => ((v % wrap) + wrap) % wrap;
  return [mod(lng * k), mod(lat * 111320)];
}
