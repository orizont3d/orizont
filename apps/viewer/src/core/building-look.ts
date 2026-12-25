// What the buildings' style and the roofs layer share, apart from both so the module's style needs no Three.js.

// The roof:shape values the roofs layer draws (three/roofs.ts); any other is left flat and the building card says so.
// onion is drawn as a dome.
export const ROOF_SHAPES = ['gabled', 'hipped', 'half-hipped', 'pyramidal', 'skillion', 'dome', 'onion', 'round', 'mansard', 'gambrel'] as const;
/** The height drawn for a building whose height the data does not have (m): low, never guessed into the colour scale;
 *  the walls and an inferred roof both stand on it. */
export const UNKNOWN_H = 9;
/** A house the pipeline's footprint rule gives a gable to (roof_src
 *  'inferred') with no height of its own is two storeys of 3.2 m, 6.4 m to the ridge; its roof at most half of it. */
export const INFERRED_GABLE_H = 2 * 3.2;
/** The height a building is drawn to: its own, else an inferred gable's house, else UNKNOWN_H. */
export const drawnHeight = (p: { h?: unknown; roof?: unknown; roof_src?: unknown }): number => (typeof p.h === 'number' ? p.h : drawnRoof(p.roof) && p.roof_src === 'inferred' ? INFERRED_GABLE_H : UNKNOWN_H);
/** Its roof's height, at most half the building's (as the pipeline's roof_of caps an estimated one). */
export const drawnRoofH = (p: { h?: unknown; roof?: unknown; roof_src?: unknown; roof_h?: unknown }): number => Math.min(typeof p.roof_h === 'number' ? p.roof_h : 0, drawnHeight(p) * 0.5);
/** OSM roof:shape spellings the wiki and the data use for the shapes we draw (any case, '_' or ' ' for '-'). */
const ROOF_ALIASES: Record<string, (typeof ROOF_SHAPES)[number]> = {
  gable: 'gabled', gabled: 'gabled', hip: 'hipped', hipped: 'hipped', 'half-hip': 'half-hipped', 'half-hipped': 'half-hipped', halfhipped: 'half-hipped',
  pyramid: 'pyramidal', pyramidal: 'pyramidal', skillion: 'skillion', shed: 'skillion', 'lean-to': 'skillion', 'mono-pitched': 'skillion', dome: 'dome', onion: 'onion',
  round: 'round', barrel: 'round', mansard: 'mansard', gambrel: 'gambrel',
};
/** The drawn shape a roof:shape value names, or null (flat, unknown, or one we do not draw). */
export function roofShape(shape: unknown): (typeof ROOF_SHAPES)[number] | null {
  if (typeof shape !== 'string') return null;
  return ROOF_ALIASES[shape.trim().toLowerCase().replace(/[_ ]+/g, '-')] ?? null;
}
export const drawnRoof = (shape: unknown): boolean => roofShape(shape) !== null;

// The height classes of the buildings' colour ramp (m).
export const HEIGHT_STOPS = [0, 12, 30, 80];

/** The ramp's colour at a height, as the style's linear interpolate draws it. */
export function rampAt(ramp: string[], h: number): string {
  const hex = (c: string) => { const v = c.replace('#', ''); const f = v.length === 3 ? v.split('').map((x) => x + x).join('') : v.slice(0, 6); return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
  const n = Math.min(ramp.length, HEIGHT_STOPS.length);
  if (!n) return '#999999';
  if (h <= HEIGHT_STOPS[0]) return ramp[0];
  for (let i = 1; i < n; i++) {
    if (h <= HEIGHT_STOPS[i]) {
      const t = (h - HEIGHT_STOPS[i - 1]) / (HEIGHT_STOPS[i] - HEIGHT_STOPS[i - 1]);
      const a = hex(ramp[i - 1]), b = hex(ramp[i]);
      return '#' + a.map((x, k) => Math.round(x + (b[k] - x) * t).toString(16).padStart(2, '0')).join('');
    }
  }
  return ramp[n - 1];
}

// The facade materials drawn (three/facade-layer.ts), from the pipeline's `material`; 0 = unknown.
export const FACADE_MATERIALS = ['brick', 'concrete', 'glass', 'stone', 'metal', 'wood', 'plaster'] as const;
export const materialIndex = (m: unknown): number => (FACADE_MATERIALS as readonly unknown[]).indexOf(m) + 1;

// The roof materials drawn (three/roof-layer.ts), from the pipeline's `roof_material`; 0 = unknown.
export const ROOF_MATERIALS = ['tiles', 'slate', 'metal', 'copper', 'glass', 'concrete', 'grass', 'wood'] as const;
export const roofMaterialIndex = (m: unknown): number => (ROOF_MATERIALS as readonly unknown[]).indexOf(m) + 1;

// Historic buildings: no lit windows unless we know where they are (we never do yet: OSM rarely maps
// windows). The pipeline's `historic` (heritage / historic tags, monument references, before 1900), a church or castle
// by kind, or a build year before 1900.
const OLD_KINDS = new Set(['church', 'cathedral', 'chapel', 'religious', 'mosque', 'synagogue', 'temple', 'monastery', 'shrine', 'castle']);
export function historicBuilding(p: Record<string, unknown> | null | undefined): boolean {
  if (!p) return false;
  return p.historic === 1 || (typeof p.kind === 'string' && OLD_KINDS.has(p.kind)) || (typeof p.year === 'number' && p.year > 0 && p.year < 1900);
}

/** The accent lightened towards white by `k`, for their edges. */
export function glassEdge(accent: string, k = 0.62): string {
  const c = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  return `#${c.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** Where a building's walls end: at its
 *  eave when the roofs layer draws its roof (the drawn height less the roof's rise, as modules/cladiri-3d wallTop cuts
 *  the extrusion), else at its drawn height; `roofsOn` false = the whole prism. Never under `base`. */
export const wallTopOf = (p: { h?: unknown; roof?: unknown; roof_src?: unknown; roof_h?: unknown; base?: unknown }, roofsOn: boolean): number => {
  const base = typeof p.base === 'number' ? p.base : 0;
  const h = typeof p.h === 'number' ? p.h : roofsOn ? drawnHeight(p) : UNKNOWN_H;
  return Math.max(base, roofsOn && drawnRoof(p.roof) ? h - drawnRoofH(p) : h);
};

/** A historic building none; a known height the whole facade; else the mapped levels, else the ground floor. With
 *  `knownOnly`, a building without a known height (h null: the cascade found none) keeps only its ground floor, and
 *  only one in GROUND_SHARE of them (by its id, the same every time), so its ground floor shows about that share of the
 *  hour's lit windows; the rest of it stays dark. */
export const GROUND_SHARE = 0.35;
const idHash = (id: unknown) => { const s = String(id ?? ''); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
export function litWindowsHeight(p: Record<string, unknown>, height: number, knownOnly = false, candle = false): number {
  if (historicBuilding(p)) return 0;
  const known = typeof p.h === 'number';
  if (known) return height;
  // With `candle`, a building without a known height gets every window
  // of its facade eligible, but candle-faint: the height comes back NEGATIVE, the shader's sign for the candle light
  if (knownOnly && candle) return -height;
  if (knownOnly) return idHash(p.id) < GROUND_SHARE ? Math.min(height, 3.2) : 0;
  const levels = typeof p.levels === 'number' && p.levels > 0 ? (p.levels as number) : 0;
  return levels ? Math.min(height, levels * 3.2) : Math.min(height, 3.2);
}
