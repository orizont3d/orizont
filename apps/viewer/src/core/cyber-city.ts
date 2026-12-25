// At night every mapped street is a line of neon in the colour of its class, with light cycles running along it (a
// MODELED traffic: how many by the street's class, never a count, never live); by day the same model turns into
// sunlight: the streets that point at the real Sun gleam, and the cycles become glints. A scan ring sweeps from the
// centre: it switches the network on ('boot'), turns night into day behind it ('dawn'), or only passes ('pulse').
// Everything here is pure and a function of the clip's clock: the same frame in Play and in an export; with reduced
// motion nothing moves (the cycles stand still, the scan is at its end). The shader is in three/cyber-city-layer.ts.
import type { Lang } from './types';

export type CyberClass = 'main' | 'connecting' | 'local';
export const CYBER_ORDER: CyberClass[] = ['main', 'connecting', 'local'];

/** One row of the legend and of the model: the OpenMapTiles road classes it holds, its neon, its width on the
 *  screen, a cycle every `slot` metres of lane at most, `fill` of the slots taken (the model's density), the cycles'
 *  speed in m/s (a typical urban speed, not a measurement). Colour, width and density all say the class. */
export interface CyberClassRow { id: CyberClass; classes: string[]; color: string; widthPx: number; /** The pulse's width on the ground (m) when the look draws in metres (`metres` > 0). */ widthM: number; slot: number; fill: number; speed: number; label: Record<Lang, string> }
export const CYBER_CLASSES: Record<CyberClass, CyberClassRow> = {
  main: { id: 'main', classes: ['motorway', 'trunk', 'primary'], color: '#ff2bd6', widthPx: 3.4, widthM: 2, slot: 110, fill: 0.8, speed: 13.9, label: { en: 'Main roads', ro: 'Drumuri principale' } },
  connecting: { id: 'connecting', classes: ['secondary', 'tertiary'], color: '#00e5ff', widthPx: 2.4, widthM: 1.5, slot: 150, fill: 0.5, speed: 11.1, label: { en: 'Connecting streets', ro: 'Străzi de legătură' } },
  local: { id: 'local', classes: ['minor'], color: '#ffb000', widthPx: 1.5, widthM: 1, slot: 210, fill: 0.22, speed: 8.3, label: { en: 'Local streets', ro: 'Străzi locale' } },
};

/** The class of a basemap road (OpenMapTiles `class`); null = not drawn (service lanes, paths, tracks, rail). */
export function cyberClassOf(cls: string): CyberClass | null {
  for (const id of CYBER_ORDER) if (CYBER_CLASSES[id].classes.includes(cls)) return id;
  return null;
}

export type CyberLoadLevel = 'whisper' | 'echo';
/** The two strengths of the load's echo (fx.cyberCity.loadLevel): a factor on everything the look draws in 'load'. */
export const LOAD_LEVELS: Record<CyberLoadLevel, number> = { whisper: 0.35, echo: 0.6 };
export type CyberScanMode = 'off' | 'boot' | 'dawn' | 'pulse';
export interface CyberScan { mode: CyberScanMode; /** Seconds into the step when the ring leaves the centre. */ at: number; /** Seconds the ring takes to reach `radius`. */ seconds: number; /** Metres. */ radius: number; /** The ring's width, metres. */ width: number; /** Where it starts ([lng, lat]); empty = the place's centre. */ centre: number[]; /** The scenario's second (since midnight) the ring leaves at, on the traffic scenario's clock instead of the step's (`at`, `seconds`); -1 = the step's clock. */ tau?: number; /** With `tau`: the simulated seconds the ring takes. */ tauSeconds?: number }

/** fx.cyberCity.*: off by default. */
export const CYBER_CITY = {
  enabled: false,
  /** 'auto' = by the real Sun's altitude at the map's clock; 'night' / 'day' hold one treatment. */
  mode: 'auto' as 'auto' | 'night' | 'day',
  /** The neon's strength at night (additive). */
  gain: 1,
  /** The line under the cycles (0 = only the cycles). */
  core: 0.38,
  /** The soft halo round a line (0 = none): the layer's own glow, no extra pass. */
  halo: 0.5,
  /** Width x (1 = the classes' px). */
  width: 1,
  /** The cycles: x faster than the modeled speed (a city seen whole needs it), the slot and the tail x longer. */
  timeScale: 22,
  lengthScale: 1,
  /** The cycle's tail, metres (x lengthScale). */
  tail: 90,
  /** Density x (1 = the classes' fill). */
  density: 1,
  /** By day: how much the streets pointing at the Sun gleam, and the glints. */
  dayGleam: 0.9,
  dayGlint: 1,
  /** By day the class colour stays as a thin line of this strength (the legend still reads). */
  dayPaint: 0.3,
  /** The neon of each class; empty = CYBER_CLASSES (the legend reads the same values). */
  colors: { main: '', connecting: '', local: '' },
  scan: { mode: 'off', at: 0.6, seconds: 5, radius: 9000, width: 320, centre: [], tau: -1, tauSeconds: 1500 } as CyberScan,
  /** At most this many street parts (nearest the view's centre first). */
  max: 16000,
  /** A line is never drawn thinner than this many device pixels across. Under a steep pitch a street across the view
   *  is foreshortened to under a pixel and shimmers; the ribbon is widened on the screen and its light scaled down
   *  by the same share, so the line keeps its weight. */
  minPx: 1.5,
  /** 0 = the lines keep their width in pixels at every zoom (the city seen whole); > 0 = the
   *  pulses are this many times the class's width in metres (widthM, 1-2 m), so they grow on the screen as the camera
   *  comes down, like their length and tail; minPx stays the floor for the distant streets. */
  metres: 0,
  /** In metres only (metres > 0): two lanes, one
   *  each way, each `laneOffset` metres (by class, x metres) off the street's axis; 1 = the two ways on one line. The
   *  overview (metres 0) keeps its single line. */
  lanes: 2,
  laneOffset: { main: 2, connecting: 1.5, local: 1 },
  /** Each way a tint within the class colour: the one way towards a warm white-gold (headlights), the other towards a
   *  red (tail lights); 0 = the class colour both ways. */
  laneTint: 0,
  /** The pulse's head: a round soft dot as wide as the line (the firefly profile, pow(1 - d, headK)), and a short soft
   *  tail behind it (pulseTail m). */
  headK: 8,
  pulseTail: 6,
  /** One slow pulse on the streets round a point (a step's own, e.g. a quiet street): within `radius` metres of
   *  `centre` ([lng, lat]) the density is not drawn: one lane only, a pulse every `every` slots, whatever the density
   *  elsewhere. radius 0 = off. */
  solo: { centre: [] as number[], radius: 0, every: 3 },
  /** Night: the neon's coloured spill on the asphalt beside the street, 0 = none. A light that falls off with the
   *  distance from the line (1 / (1 + (d / spillFall)^2)), out to spillReach metres on each side. Drawn, a model. */
  spill: 0,
  spillReach: 14,
  spillFall: 4,
  /** Night: a drawn mist low along the streets (0 = none), its colour, its drift (m/s on the clip's clock) and the
   *  size of its patches (m). A mood, a model: never a measurement. */
  mist: 0,
  mistColor: '#7d8798',
  mistDrift: 0.3,
  mistScale: 34,
  /** The least luminance on the frame (0 = none; 0.02-0.06 is a dark blue-grey night): a screen blend of floorColor,
   *  so nothing is pure black (no banding in the export) and the lights stay where they are. */
  floor: 0,
  floorColor: '#1a2230',
  /** Night, on the buildings (three/volumes-layer.ts): the street's coloured light on the walls, strongest at their foot
   *  and falling off with the height (facadeFall m), 0 = none. The cheap version: a tint by the height over the
   *  street, not by the distance to the nearest ribbon (the walls of a close-up line the streets). Drawn, a model. */
  facadeSpill: 0,
  facadeFall: 6,
  /** Night: a rim of that light on the buildings' corners and top edges (rimWidth m wide), stronger where the wall is
   *  seen at a grazing angle and nearer the street, 0 = none. Drawn, a model. */
  rim: 0,
  rimWidth: 0.6,
  /** The spill's and the rim's colour; empty = the mean of the class colours drawn. */
  lightColor: '',
  /** '' = the basemap's roads; a map layer's id = the lines that layer draws (one
   *  class, the main road's), e.g. the recorded flights, their pulses running the way the points go. */
  feed: '',
  /** With `feed`: only the features whose property of this name is truthy (the low tracks: 'low'); '' = all. */
  feedOnly: '',
  /** With `feed`: the share of its lines that carry pulses (1 in ~8: each pulse readable on a dense corridor), picked by the line's seed. */
  feedShare: 1,
  /** The tail narrows to this share of the head's width at its end (pixels mode); 0 = off. */
  taper: 0,
  /** 'class' = the neon of the road class; 'load' = every element here (the lines, their spill and mist on the ground,
   *  the street's light and rim on the walls) takes the color of the load of the nearest simulated street
   *  (three/traffic-load-field.ts: the traffic scenario's ramp and steps), as a faint echo of the bundles: the class
   *  colors and the modeled cycles are not drawn, and a street the scenario does not simulate gets no light. The least
   *  luminance (`floor`) stays its own neutral color: it covers the whole frame. */
  colorBy: 'class' as 'class' | 'load',
  /** With 'load': how faint the echo is (LOAD_LEVELS), a factor on the lines, the ground and the walls alike. */
  loadLevel: 'whisper' as CyberLoadLevel,
};
export type CyberCityLook = typeof CYBER_CITY;
export const cyberDefaults = (): CyberCityLook => ({ ...CYBER_CITY, colors: { ...CYBER_CITY.colors }, scan: { ...CYBER_CITY.scan, centre: [] }, solo: { ...CYBER_CITY.solo, centre: [] }, laneOffset: { ...CYBER_CITY.laneOffset } });

/** The colours drawn, in CYBER_ORDER: the shader's uniforms and the legend both read this. */
export function cyberColors(look: Pick<CyberCityLook, 'colors'> = CYBER_CITY): string[] {
  return CYBER_ORDER.map((id) => look.colors?.[id] || CYBER_CLASSES[id].color);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** How much of the day treatment at a Sun altitude (degrees): 0 through the night and the nautical dusk, 1 from 6
 *  degrees up; the look's mode can hold either end. */
export function cyberDay(look: Pick<CyberCityLook, 'mode'>, sunAltitude: number): number {
  return look.mode === 'night' ? 0 : look.mode === 'day' ? 1 : smooth(-4, 6, sunAltitude);
}

/** The Sun's direction on the ground in the layer's metres (x east, y north) from its azimuth (degrees from north,
 *  clockwise). */
export function sunGround(azimuth: number): [number, number] {
  const a = (azimuth * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
}

/** How much a street running along `dir` (unit, either way) points at the Sun: 1 along its azimuth, 0 across. The
 *  shader computes the same (GLEAM_POWER). A model of direction only: no building shades the street here. */
export const GLEAM_POWER = 6;
export function gleam(dir: [number, number], sun: [number, number]): number {
  return Math.pow(Math.abs(dir[0] * sun[0] + dir[1] * sun[1]), GLEAM_POWER);
}

/** The scan ring `t` seconds into its step: its radius in metres (eased out, so it lands softly) and how far it is
 *  (0..1). Before `at`: radius 0; after: `radius`, done. Reduced motion: the end state, no ring on the way. */
export function scanAt(scan: CyberScan, t: number, still = false): { radius: number; k: number; active: boolean } {
  if (scan.mode === 'off') return { radius: 0, k: 1, active: false };
  if (still) return { radius: scan.radius, k: 1, active: false };
  const k = clamp01((t - scan.at) / Math.max(0.01, scan.seconds));
  const eased = 1 - Math.pow(1 - k, 2.2);
  return { radius: eased * scan.radius, k, active: k > 0 && k < 1 };
}

/** The same ring on the traffic scenario's clock: it leaves at the scenario's second `scan.tau` and takes
 *  `scan.tauSeconds` simulated seconds, whatever step the clip is on (a pure function of `tau`, so the streets and
 *  the scenario's own layer agree in Play and in the export). Null when the scan keeps the step's clock. */
export function scanAtTau(scan: CyberScan, tau: number | null | undefined, still = false): { radius: number; k: number; active: boolean } | null {
  if (!(typeof scan.tau === 'number' && scan.tau >= 0)) return null;
  if (tau == null || !Number.isFinite(tau)) return scanAt(scan, 0, true);
  return scanAt({ ...scan, at: 0, seconds: Math.max(0.01, scan.tauSeconds ?? 1500) }, tau - scan.tau, still);
}

/** The factor of the load's echo: LOAD_LEVELS in 'load', 1 otherwise. */
export const cyberLoadGain = (look: Partial<Pick<CyberCityLook, 'colorBy' | 'loadLevel'>>): number => (look.colorBy === 'load' ? LOAD_LEVELS[look.loadLevel ?? 'whisper'] ?? LOAD_LEVELS.whisper : 1);

/** The seeded draw the shader makes for a slot of a lane (GLSL: the same arithmetic, `slotDraw`), 0..1. */
export function slotDraw(slot: number, seed: number, lane: number): number {
  const fr = (x: number) => x - Math.floor(x);
  const a = fr(slot * 0.1031 + seed * 37.719), b = fr(lane * 0.257 + seed * 91.137 + 0.5);
  return fr((a + b) * (a * 33.33 + b * 17.17 + 1.0) * 7.0);
}

/** Where the cycles of one lane are at `time` (seconds of the clip): the distance along the street of every head
 *  between 0 and `length` metres. What the shader draws, for the tests and for a static description. */
export function cyclesOn(row: CyberClassRow, look: Pick<CyberCityLook, 'timeScale' | 'lengthScale' | 'density'>, seed: number, lane: 1 | -1, length: number, time: number): number[] {
  // The heads move toward growing d * lane (the tail behind them), as the shader
  const slot = row.slot * look.lengthScale, shift = -time * row.speed * look.timeScale + seed * slot * 7.3, out: number[] = [];
  // s = d * lane + shift; a head sits where s / slot is a whole number
  const from = Math.floor(Math.min(shift, lane * length + shift) / slot), to = Math.ceil(Math.max(shift, lane * length + shift) / slot);
  for (let n = from; n <= to; n++) {
    const d = (n * slot - shift) * lane;
    if (d < 0 || d > length) continue;
    if (slotDraw(n - 1, seed, lane) < clamp01(row.fill * look.density)) out.push(d);
  }
  return out.sort((a, b) => a - b);
}

export interface CyberLine { coords: [number, number][]; cls: CyberClass; seed: number; z?: number[] }
export interface CyberBuffers { position: Float32Array; side: Float32Array; across: Float32Array; d: Float32Array; seed: Float32Array; cls: Float32Array; width: Float32Array; fade: Float32Array; index: Uint32Array; segments: number; metres: Record<CyberClass, number> }

/** A lesser street fades to CROSS_FADE over CROSS_REACH metres
 *  into a node it shares with a greater one (main > connecting > local); the greater one runs on unbroken. */
export const CROSS_FADE = 0.2, CROSS_REACH = 10;

/** The streets as ribbons in local metres: per segment four vertices carrying the across direction (the shader
 *  widens them to pixels, with a halo skirt), the distance along the line, the line's seed, its class and px width.
 *  Deterministic: the same lines give the same buffers. `metres` is the drawn length by class (the tiles in view,
 *  not the city's total). */
export function buildCyberRibbons(lines: CyberLine[]): CyberBuffers {
  const pos: number[] = [], side: number[] = [], across: number[] = [], dist: number[] = [], seed: number[] = [], cls: number[] = [], width: number[] = [], index: number[] = [];
  const metres: Record<CyberClass, number> = { main: 0, connecting: 0, local: 0 };
  let v = 0;
  // The ribbons are blended "over"
  // (one, one minus source alpha), so the one drawn last wins at a crossing: the local streets first, the main roads
  // last (a stable sort: the order inside a class stays the lines' own, the buffers stay deterministic).
  const drawOrder = [...lines].sort((a, b) => CYBER_ORDER.indexOf(b.cls) - CYBER_ORDER.indexOf(a.cls));
  // the nodes of each class (its vertices on a 1 m grid): a vertex of a lesser street on a greater one's node is a crossing
  const key = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`;
  const nodes: Set<string>[] = CYBER_ORDER.map(() => new Set<string>());
  for (const l of lines) { const k = CYBER_ORDER.indexOf(l.cls); for (const [x, y] of l.coords) nodes[k].add(key(x, y)); }
  const crossing = (k: number, x: number, y: number) => { for (let g = 0; g < k; g++) if (nodes[g].has(key(x, y))) return true; return false; };
  const fade: number[] = [];
  for (const line of drawOrder) {
    const k = CYBER_ORDER.indexOf(line.cls), w = CYBER_CLASSES[line.cls].widthPx;
    // the line's points with the fade split in: a point CROSS_REACH from a crossing, so the fade spans only those metres
    const c0 = line.coords, z0s = line.z;
    const c: [number, number][] = [], zs: number[] = [], f: number[] = [];
    for (let i = 0; i < c0.length; i++) {
      const here = crossing(k, c0[i][0], c0[i][1]);
      if (i > 0) {
        const [ax, ay] = c0[i - 1], [bx, by] = c0[i], L = Math.hypot(bx - ax, by - ay), za = z0s?.[i - 1] ?? 0, zb = z0s?.[i] ?? 0;
        const before = crossing(k, ax, ay);
        if (before && L > 2 * CROSS_REACH) { const t = CROSS_REACH / L; c.push([ax + (bx - ax) * t, ay + (by - ay) * t]); zs.push(za + (zb - za) * t); f.push(1); }
        if (here && L > 2 * CROSS_REACH) { const t = 1 - CROSS_REACH / L; c.push([ax + (bx - ax) * t, ay + (by - ay) * t]); zs.push(za + (zb - za) * t); f.push(1); }
      }
      c.push(c0[i]); zs.push(z0s?.[i] ?? 0); f.push(here ? CROSS_FADE : 1);
    }
    let along = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x0, y0] = c[i], [x1, y1] = c[i + 1];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      if (!(len > 0.3)) continue;
      const nx = -dy / len, ny = dx / len;
      const z0 = zs[i], z1 = zs[i + 1];
      for (const [x, y, z, a, dd, ff] of [[x0, y0, z0, 1, along, f[i]], [x0, y0, z0, -1, along, f[i]], [x1, y1, z1, 1, along + len, f[i + 1]], [x1, y1, z1, -1, along + len, f[i + 1]]]) {
        pos.push(x, y, z); side.push(nx, ny); across.push(a); dist.push(dd); seed.push(line.seed); cls.push(k); width.push(w); fade.push(ff);
      }
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      v += 4; along += len;
    }
    metres[line.cls] += along;
  }
  return { position: new Float32Array(pos), side: new Float32Array(side), across: new Float32Array(across), d: new Float32Array(dist), seed: new Float32Array(seed), cls: new Float32Array(cls), width: new Float32Array(width), fade: new Float32Array(fade), index: new Uint32Array(index), segments: v / 4, metres };
}

/** The legend's rows: the classes in the colours drawn; by day the Sun's line first. */
export function cyberLegend(lang: Lang, look: Pick<CyberCityLook, 'colors'> = CYBER_CITY, day = false): { color: string; label: string }[] {
  const colors = cyberColors(look);
  const rows = CYBER_ORDER.map((id, i) => ({ color: colors[i], label: CYBER_CLASSES[id].label[lang] }));
  return day ? [{ color: CYBER_SUN, label: lang === 'ro' ? 'Străzi îndreptate spre Soare (model de direcție)' : 'Streets pointing at the Sun (a model of direction)' }, ...rows] : rows;
}
/** The day treatment's light: the low Sun's warm white. */
export const CYBER_SUN = '#fff1c9';

/** What the layer is and is not, for the legend's note and the frame. */
export function cyberNotes(lang: Lang, day = false): string[] {
  return lang === 'ro'
    ? [day ? 'Strălucirea: direcția străzii față de azimutul real al Soarelui; umbrele clădirilor nu intră în model' : 'Luminile care curg: trafic modelat după clasa străzii, accelerat, nu în timp real', 'Străzile: OpenStreetMap (clasa drumului), ODbL']
    : [day ? 'The gleam: the street\'s direction against the real Sun\'s azimuth; the buildings\' shadows are not in the model' : 'The running lights: traffic modeled by street class, sped up, not live', 'Streets: OpenStreetMap (road class), ODbL'];
}

/** Metres on the ground of one screen pixel at a zoom and latitude (512 px tiles, as MapLibre). */
export function metresPerPixel(zoom: number, lat: number): number {
  return (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * Math.pow(2, zoom));
}

/** The widening of a ribbon on the screen (minPx): the line `lineMetres` wide covers `pxPerMetre` device pixels a
 *  metre across here; under `minPx` it is widened to minPx and its light scaled by `cover`, so the drawn energy is
 *  the same (a street foreshortened under a steep pitch stays a steady line, not a shimmer). The shader does the same
 *  (three/cyber-city-layer.ts, at most MAX_WIDEN). */
export const MAX_WIDEN = 12;
export function ribbonWiden(lineMetres: number, pxPerMetre: number, minPx: number): { scale: number; cover: number } {
  const px = lineMetres * pxPerMetre;
  const scale = Math.min(MAX_WIDEN, px > 1e-9 ? Math.max(1, minPx / px) : MAX_WIDEN);
  return { scale, cover: 1 / scale };
}

/** The spill's light at `d` metres from the line's centre: 1 on the line, half at spillFall, nothing past spillReach
 *  (the last fifth eased to zero, no hard edge). The shader computes the same. */
export function spillAt(d: number, look: Pick<CyberCityLook, 'spillFall' | 'spillReach'>): number {
  if (d >= look.spillReach) return 0;
  const k = d / Math.max(0.01, look.spillFall), edge = smooth(look.spillReach, look.spillReach * 0.8, d);
  return edge / (1 + k * k);
}

/** The frame's least luminance after the floor (a screen blend): `v` (0..1, linear in the blend) becomes at least
 *  floor, white stays white, the order of two values is kept. */
export function floorBlend(v: number, floor: number): number {
  return floor + v * (1 - floor);
}

/** The street's light on the buildings for the volumes layer: the colour times the strength of the facade spill and of
 *  the rim (linear 0..1 per channel, as the shader adds them), the spill's fall-off height and the rim's width. All
 *  zero when the look is off or held in the day treatment; at 'auto' the shader fades them out with the Sun. */
export function streetLight(look: Pick<CyberCityLook, 'enabled' | 'mode' | 'colors' | 'facadeSpill' | 'facadeFall' | 'rim' | 'rimWidth' | 'lightColor'> & Partial<Pick<CyberCityLook, 'colorBy' | 'loadLevel'>>): { spill: [number, number, number]; fall: number; rim: [number, number, number]; width: number; byLoad?: boolean } {
  const off = { spill: [0, 0, 0] as [number, number, number], fall: Math.max(0.5, look.facadeFall ?? 6), rim: [0, 0, 0] as [number, number, number], width: Math.max(0.05, look.rimWidth ?? 0.6) };
  if (!look.enabled || look.mode === 'day' || (!(look.facadeSpill > 0) && !(look.rim > 0))) return off;
  const hex = (c: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(c.trim()); const v = m ? parseInt(m[1], 16) : 0; return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
  // The strengths alone, at the echo's level; the shader multiplies them by the color of the load of the street
  // nearest each wall (three/traffic-load-field.ts loadLight)
  if (look.colorBy === 'load') { const g = cyberLoadGain(look), k = (v: number) => [1, 1, 1].map(() => Math.max(0, v) * g) as [number, number, number]; return { ...off, spill: k(look.facadeSpill), rim: k(look.rim), byLoad: true }; }
  const base = look.lightColor ? hex(look.lightColor) : cyberColors(look).map(hex).reduce((a, b) => a.map((x, i) => x + b[i] / 3), [0, 0, 0]);
  const times = (k: number) => base.map((x) => x * Math.max(0, k)) as [number, number, number];
  return { ...off, spill: times(look.facadeSpill), rim: times(look.rim) };
}

/** A class's line on the ground (m) at a zoom: in pixels (metres 0: widthPx x width, the same on the screen at every
 *  zoom) or in metres (widthM x metres, growing on the screen as the camera comes down). The shader does the same. */
export function lineMetres(cls: CyberClass, look: Pick<CyberCityLook, 'metres' | 'width'>, zoom: number, lat: number): number {
  const row = CYBER_CLASSES[cls];
  return look.metres > 0 ? row.widthM * look.metres : row.widthPx * look.width * metresPerPixel(zoom, lat);
}
/** That line's width on the screen, face on, at the frame's centre (px), never under minPx. */
export function linePx(cls: CyberClass, look: Pick<CyberCityLook, 'metres' | 'width' | 'minPx'>, zoom: number, lat: number): number {
  return Math.max(look.minPx, lineMetres(cls, look, zoom, lat) / metresPerPixel(zoom, lat));
}
/** The solo pulse (fx.cyberCity.solo): slot `n` of a lane is lit when it is the +1 lane and n is a multiple of
 *  `every` (GLSL mod: never negative). Deterministic, no draw. */
export function soloOn(n: number, lane: 1 | -1, every: number): boolean {
  const e = Math.max(1, Math.round(every));
  return lane === 1 && ((n % e) + e) % e === 0;
}

/** The water under the ground light. The basemap's water polygons (local
 *  metres, rings) filled into a `size` x `size` mask over `box` ([minX, minY, maxX, maxY]), row 0 at minY, by scanlines
 *  (even-odd within a polygon, so its islands stay land; overlapping polygons stay water): 255 = water, 0 = land. The layer samples it under the spill and the mist,
 *  so light falls on asphalt and land only; the water's own reflections are fx.waterMirror's. */
export function waterMask(polys: [number, number][][][], box: [number, number, number, number], size: number): Uint8Array {
  const out = new Uint8Array(size * size), [x0, y0, x1, y1] = box, sx = (x1 - x0) / size, sy = (y1 - y0) / size;
  if (!(sx > 0 && sy > 0)) return out;
  for (const poly of polys) {
    let lo = Infinity, hi = -Infinity;
    for (const ring of poly) for (const [, y] of ring) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const r0 = Math.max(0, Math.floor((lo - y0) / sy)), r1 = Math.min(size - 1, Math.ceil((hi - y0) / sy));
    for (let r = r0; r <= r1; r++) {
      const y = y0 + (r + 0.5) * sy, xs: number[] = [];
      for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[j];
        if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - x0) / sx - 0.5)), c1 = Math.min(size - 1, Math.floor((xs[k + 1] - x0) / sx - 0.5));
        for (let c = c0; c <= c1; c++) out[r * size + c] = 255; // even-odd within a polygon; polygons (and their copies in other tiles) add up
      }
    }
  }
  return out;
}
/** The mask at a point (local metres): 1 water, 0 land or outside the box. The shader samples the same texture. */
export function waterAt(mask: Uint8Array, box: [number, number, number, number], size: number, x: number, y: number): number {
  const c = Math.floor(((x - box[0]) / (box[2] - box[0])) * size), r = Math.floor(((y - box[1]) / (box[3] - box[1])) * size);
  return c < 0 || r < 0 || c >= size || r >= size ? 0 : mask[r * size + c] / 255;
}
/** The ground's light at `d` metres from a street over a point `water` (0..1) wet: the spill, none on the water. */
export const groundSpill = (d: number, look: Pick<CyberCityLook, 'spillFall' | 'spillReach'>, water: number) => spillAt(d, look) * (1 - Math.min(1, Math.max(0, water)));

/** The round head of a pulse in metres (the shader's, metres mode): `u` metres along from the head's centre, `dx`
 *  across from its lane's centre, a dot of radius `r` (the line's half width): pow(1 - d / r, k), the same both ways,
 *  so its aspect is 1:1 on the ground. */
export function pulseHead(u: number, dx: number, r: number, k: number): number {
  return Math.pow(Math.max(0, 1 - Math.hypot(u, dx) / Math.max(1e-6, r)), Math.max(0.5, k));
}
/** The pulse's tail at `u` metres from the head (negative = behind): nothing ahead, fading over `len` metres behind. */
export function pulseTailAt(u: number, len: number): number {
  return u > 0 ? 0 : Math.pow(Math.min(1, Math.max(0, 1 + u / Math.max(0.5, len))), 2);
}
/** Where a lane runs across the street (m, signed, + on the ribbon's positive side): lane +1 on +, lane -1 on -, each
 *  laneOffset (by class, x metres) off the axis; 0 with one lane or in pixels (the overview). Lane +1's cycles run
 *  towards the line's start (cyclesOn), lane -1's towards its end: right-hand traffic. */
export function laneCentre(lane: 1 | -1, cls: CyberClass, look: Pick<CyberCityLook, 'metres' | 'lanes' | 'laneOffset'>): number {
  return look.metres > 0 && look.lanes > 1 ? lane * (look.laneOffset?.[cls] ?? 0) * look.metres : 0;
}
