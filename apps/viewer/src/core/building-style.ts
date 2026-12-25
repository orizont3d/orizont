// The building style kit: ONE switch, `fx.buildingStyle.style`, for the looks drawn on the walls of the buildings by
// three/city-layer.ts: 'brick' (toy-brick courses and studs), 'rainbow' (hue by height), 'neon' (night lines), 'toon'
// and 'ink' (the existing paper and screentone, fx.ink). The maths lives here (pure, tested); the GL work is in
// three/building-style.ts.
//
// The rule (nothing competes with the colors of the data): 'brick' is relief only (it darkens and lightens
// what is under it, never tints it), so it may sit on any coding; 'toon' too (its tones, windows and outline only
// lighten or darken the color under them, so a data color stays the one color of the building); 'rainbow' and 'neon' bring colors of their own, so
// they are drawn only where the buildings carry no data color (fx.extrusion.mode 'mono' or 'grey').
/** A closed ring in local meters (x east, y north), the same shape as three/walls.ts'. */
export type Ring = [number, number][];

export type BuildingStyleName = 'off' | 'brick' | 'rainbow' | 'neon' | 'toon' | 'ink';

export interface BuildingStyle {
  style: BuildingStyleName;
  /** 0..1: the whole style faded against the plain buildings. */
  strength: number;
  brick: {
    /** The stud pitch in meters; the course, the brick's length and the stud follow it in a toy brick's proportions. */
    module: number;
    /** How dark the joints and how strong the bevel are (0..1). */
    relief: number;
    /** How much one brick differs from the next in lightness (0..0.5). */
    jitter: number;
    studs: boolean;
    /** Studs only from this zoom (they are under a pixel before it). */
    studsFromZoom: number;
    /** The most studs drawn at once (the nearest buildings first). */
    maxStuds: number;
  };
  rainbow: {
    /** Meters over which the hue runs from `hueLow` to `hueHigh` (taller keeps `hueHigh`). */
    span: number;
    /** Meters per flat band (0 = a smooth run). */
    bands: number;
    hueLow: number;
    hueHigh: number;
    saturation: number;
    value: number;
    /** Hue turns per second (0 = still; still with reduced motion). */
    speed: number;
    /** Buildings whose height is not known: no hue (null over wrong). */
    unknown: string;
  };
  neon: {
    colorA: string;
    colorB: string;
    /** Meters between the floor lines. */
    spacing: number;
    /** The line's width in meters. */
    width: number;
    glow: number;
    /** 0..1: how dark the wall goes under the lines. */
    wall: number;
    /** Share of the buildings whose lines blink (0 = none; none with reduced motion). */
    flicker: number;
    /** Lit by day too (off: only as the night comes, like the windows). */
    always: boolean;
  };
  toon: {
    /** How much the roofs are lightened (0..0.5): the first of the three tones. */
    light: number;
    /** How much the walls in the shade are darkened (0..0.6): the third tone; the walls facing the light stay as drawn. */
    shade: number;
    /** Where a wall turns from lit to shaded: the cosine between its normal and the light (-1..1). */
    step: number;
    /** Windows drawn on walls of a measured height only (null over wrong: no floors invented on a stand-in height). */
    windows: boolean;
    /** Meters per floor for the windows' rows; the window bays are `bay` meters apart. */
    floor: number;
    bay: number;
    /** How dark the windows are (0..0.6). */
    windowDark: number;
    /** The outline's width in meters (corners and the top edge); 0 = none. */
    outline: number;
    /** How dark the outline is (0..1). */
    outlineDark: number;
    /** The light's direction for the tones, fixed so the look does not change with the hour (an illustration, not the
     *  sun): azimuth in degrees from north, clockwise. */
    azimuth: number;
  };
}

export const BUILDING_STYLE: BuildingStyle = {
  style: 'off',
  strength: 1,
  brick: { module: 1.6, relief: 0.35, jitter: 0.1, studs: true, studsFromZoom: 16, maxStuds: 20000 },
  rainbow: { span: 120, bands: 0, hueLow: 0.66, hueHigh: 0, saturation: 0.8, value: 0.95, speed: 0, unknown: '#b9b9b9' },
  neon: { colorA: '#3df5ff', colorB: '#ff3df0', spacing: 3.2, width: 0.18, glow: 1, wall: 0.55, flicker: 0, always: false },
  toon: { light: 0.22, shade: 0.28, step: 0.1, windows: true, floor: 3.2, bay: 3, windowDark: 0.3, outline: 0.25, outlineDark: 0.55, azimuth: 315 },
};

/** A copy of the defaults (the nested objects are the caller's own). */
export const buildingStyleDefaults = (): BuildingStyle => ({ ...BUILDING_STYLE, brick: { ...BUILDING_STYLE.brick }, rainbow: { ...BUILDING_STYLE.rainbow }, neon: { ...BUILDING_STYLE.neon }, toon: { ...BUILDING_STYLE.toon } });

/** The buildings carry a data color (the height ramp, the use classes): a style with colors of its own stays off. */
export const dataCoded = (extrusionMode: string): boolean => extrusionMode !== 'mono' && extrusionMode !== 'grey';

export type DrawnStyle = 'off' | 'brick' | 'rainbow' | 'neon' | 'toon';

/** What the walls layer draws: 'ink' is the ink path's (fx.ink), 'rainbow' and 'neon' give way to a data coding. */
export function drawnStyle(look: Pick<BuildingStyle, 'style' | 'strength'>, extrusionMode: string): DrawnStyle {
  if (look.style === 'off' || look.style === 'ink' || !(look.strength > 0)) return 'off';
  if (look.style === 'brick' || look.style === 'toon') return look.style;
  return dataCoded(extrusionMode) ? 'off' : look.style;
}

/** A toy brick's proportions from its stud pitch: a 2 x 4 brick is 4 pitches long and 1.2 high, the stud 0.6 of a
 *  pitch across and 0.21 high; the joint is a hair between two bricks. All in meters. */
export function brickDims(module: number) {
  const m = Math.max(0.2, module);
  return { length: m * 4, course: m * 1.2, mortar: m * 0.05, studRadius: m * 0.3, studHeight: m * 0.21 };
}

/** The running bond's brick under a point of a wall (u along it, v up it, meters): its column, its course and where
 *  the point sits in it. The TypeScript twin of the shader's cell (three/building-style.ts), for the tests. */
export function brickCell(u: number, v: number, module: number) {
  const d = brickDims(module);
  const row = Math.floor(v / d.course);
  const x = u + (((row % 2) + 2) % 2) * 0.5 * d.length;
  const col = Math.floor(x / d.length);
  const fx = x - col * d.length, fy = v - row * d.course;
  const edge = Math.min(fx, d.length - fx, fy, d.course - fy);
  return { col, row, fx, fy, joint: edge < d.mortar / 2 };
}

/** The toon's fixed light in the local frame (x east, y north, z up), from its azimuth, 40 degrees up. */
export function toonLight(azimuth: number): [number, number, number] {
  const a = (azimuth * Math.PI) / 180, up = (40 * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(up), Math.cos(a) * Math.cos(up), Math.sin(up)];
}

/** Which of the three tones a face takes: 0 a roof (lightened), 1 a wall facing the light (as drawn), 2 a wall in the
 *  shade (darkened). The TypeScript twin of the shader's step, for the tests. */
export function toonTone(normal: [number, number, number], light: [number, number, number], step: number): 0 | 1 | 2 {
  if (normal[2] > 0.5) return 0;
  const l = Math.hypot(light[0], light[1]) || 1;
  return (normal[0] * light[0] + normal[1] * light[1]) / l > step ? 1 : 2;
}

/** Whether a point of a wall (u along it, v up it, meters) is in a window: a bay every `bay` meters, a row every
 *  `floor`, the window 0.5 of the bay wide and 0.45 of the floor high, none on the ground floor's lower half, none above
 *  the top floor, and none on a wall whose height is not measured. */
export function inWindow(u: number, v: number, top: number, known: boolean, floor: number, bay: number): boolean {
  if (!known || !(floor > 0) || !(bay > 0) || v > top - floor * 0.4 || v < floor * 0.45) return false;
  const fu = u / bay - Math.floor(u / bay), fv = v / floor - Math.floor(v / floor);
  return Math.abs(fu - 0.5) < 0.25 && fv > 0.3 && fv < 0.75;
}

/** The hue (0..1) of a height: a straight run over `span`, in flat bands when asked, held past the span; null for a
 *  height that is not known. `shift` (turns) is the animation's, and wraps. */
export function hueOfHeight(h: number | null, r: Pick<BuildingStyle['rainbow'], 'span' | 'bands' | 'hueLow' | 'hueHigh'>, shift = 0): number | null {
  if (h === null || !Number.isFinite(h)) return null;
  const hh = r.bands > 0 ? Math.floor(Math.max(0, h) / r.bands) * r.bands : Math.max(0, h);
  const t = Math.min(1, hh / Math.max(1, r.span));
  const hue = r.hueLow + (r.hueHigh - r.hueLow) * t + shift;
  return ((hue % 1) + 1) % 1;
}

/** HSV to RGB (0..1 each), the same formula as the shader's. */
export function hsv2rgb(h: number, s: number, v: number): [number, number, number] {
  const k = (n: number) => { const p = Math.abs((((h + n) % 1) + 1) % 1 * 6 - 3); return v * (1 + s * (Math.min(1, Math.max(0, p - 1)) - 1)); };
  return [k(1), k(2 / 3), k(1 / 3)];
}

/** How far along a wall the nearest neon line is (meters): the floor lines every `spacing`, the roof line at `top`,
 *  the two corners. Unknown heights get no floor lines (we do not know their floors), only the outline. */
export function neonDistance(along: number, len: number, v: number, top: number, spacing: number, known: boolean): number {
  const outline = Math.min(Math.abs(top - v), along, len - along);
  if (!known || !(spacing > 0)) return outline;
  const f = v / spacing - Math.floor(v / spacing);
  return Math.min(outline, Math.min(f, 1 - f) * spacing);
}

const inside = (x: number, y: number, r: Ring): boolean => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/**
 * The studs on a flat roof: a grid of one pitch, laid along the footprint's longest wall (so the rows follow the
 * building, not the north), a stud kept when it and its rim stand on the roof and out of the courtyards. A big roof
 * that would pass `cap` studs gets every second row and column (and so on) instead: decimated, still even.
 */
export function studPoints(ring: Ring, holes: Ring[], module: number, cap = 600): [number, number][] {
  if (ring.length < 4) return [];
  const pitch0 = Math.max(0.2, module), r = brickDims(module).studRadius;
  let best = 0, ax = 1, ay = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const dx = ring[i + 1][0] - ring[i][0], dy = ring[i + 1][1] - ring[i][1], l = Math.hypot(dx, dy);
    if (l > best) { best = l; ax = dx / l; ay = dy / l; }
  }
  if (!(best > 0)) return [];
  // The footprint in the frame of its longest wall: s along it, t across it.
  let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (const [x, y] of ring) { const s = x * ax + y * ay, t = -x * ay + y * ax; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
  const on = (x: number, y: number) => inside(x, y, ring) && !holes.some((h) => inside(x, y, h));
  for (let stride = 1; stride <= 64; stride *= 2) {
    const pitch = pitch0 * stride;
    const ns = Math.floor((s1 - s0) / pitch), nt = Math.floor((t1 - t0) / pitch);
    if (ns * nt > cap * 6) continue; // far over the cap even before the footprint test: the next stride
    const out: [number, number][] = [];
    // The grid centerd on the box, so both ends of a wall keep the same margin.
    const so = s0 + ((s1 - s0) - ns * pitch) / 2 + pitch / 2, to = t0 + ((t1 - t0) - nt * pitch) / 2 + pitch / 2;
    for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
      const s = so + i * pitch, t = to + j * pitch;
      const x = s * ax - t * ay, y = s * ay + t * ax;
      if (on(x, y) && on(x + r, y) && on(x - r, y) && on(x, y + r) && on(x, y - r)) out.push([x, y]);
    }
    if (out.length <= cap) return out;
  }
  return [];
}

/** How many of the buildings (nearest first) get their studs before the budget is spent: whole buildings only, so no
 *  roof is left half studded. */
export function studBudget(counts: number[], max: number): number {
  let total = 0;
  for (let i = 0; i < counts.length; i++) { total += counts[i]; if (total > max) return i; }
  return counts.length;
}

/** The animation's clock for a style: 0 with reduced motion or when nothing in the style moves. */
export function styleMoves(look: BuildingStyle, drawn: DrawnStyle, reducedMotion: boolean): boolean {
  if (reducedMotion) return false;
  return (drawn === 'rainbow' && look.rainbow.speed !== 0) || (drawn === 'neon' && look.neon.flicker > 0);
}
