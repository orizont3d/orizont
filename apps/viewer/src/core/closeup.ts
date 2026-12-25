// MapLibre draws down to about zoom 24; the clip's camera goes on to the zoom of 1:1 (core/scale.ts zoomForRatio,
// ~27.6 at Cluj-Napoca), and between CLOSEUP.from and CLOSEUP.to a Three.js scene of the square's setts
// (three/closeup-stones.ts) fades in over the map, drawn from the same camera (the clip's five numbers read as
// MapLibre reads them), in motion, as the globe hand-over of the opening (core/globe-opening.ts). Everything here is
// pure and on the clip's camera alone, so Play and the export agree frame by frame.
import { metresPerPixel } from './scale';
import { MAP_FOV } from './camera-presets';

export interface CloseupLook {
  enabled: boolean;
  /** The clip's zoom where the close-up starts to show over the map, and where it has replaced it. */
  from: number; to: number;
  /** The stone and the joints (sRGB as written, the mapped paving's own defaults, fx.paving). */
  color: string; joint: string;
  /** The layout's seed (the stones' shapes, tilts and tones). */
  seed: number;
}
export const CLOSEUP: CloseupLook = { enabled: false, from: 22.2, to: 23.4, color: '#a19d96', joint: '#6c6964', seed: 14 };

/** One sett's pitch in metres (a ~10 cm cube and its joint), the mapped paving's own (three/paving-layer.ts), so the
 *  two patterns coincide while they cross-fade. */
export const SETT_M = 0.11;
/** How far from the close-up's anchor (metres) the camera's centre may be for the close-up to show whole, and where
 *  it is gone: the scene holds paving only, so it never covers the map over anything mapped elsewhere. */
export const CLOSEUP_REACH_M = { whole: 12, gone: 30 };

type StoryLike = { steps: { cam: readonly number[]; path?: readonly (readonly number[])[]; fx?: unknown }[] };
const lookOfStep = (fx: unknown) => (fx as { closeup?: Partial<CloseupLook> } | undefined)?.closeup;

/** The story's close-up: the look of its last step that turns fx.closeup on, and the anchor (the ground point that
 *  step's camera ends on); null for a story without one. */
export function closeupOfStory(story: StoryLike): { look: CloseupLook; anchor: [number, number] } | null {
  for (let i = story.steps.length - 1; i >= 0; i--) {
    const st = story.steps[i], look = lookOfStep(st.fx);
    if (!look?.enabled) continue;
    const end = st.path?.length ? st.path[st.path.length - 1] : st.cam;
    return { look: { ...CLOSEUP, ...look, enabled: true }, anchor: [end[0], end[1]] };
  }
  return null;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The close-up's share over the map at the clip's zoom: 0 up to `from`, 1 from `to`, smooth between (the map's own
 *  share is what shows through, 1 minus this). */
export const closeupAlpha = (zoom: number, look: Pick<CloseupLook, 'from' | 'to'> = CLOSEUP): number => (look.to > look.from ? smooth(look.from, look.to, zoom) : zoom >= look.to ? 1 : 0);

// MapLibre's own Mercator (its earth radius), as three/layer-camera.ts localFrame, without the library: pure.
const ML_CIRCUMFERENCE = 2 * Math.PI * 6371008.8;
const mercX = (lng: number) => (180 + lng) / 360;
const mercY = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;

/** A point in metres east and north of `origin` (the local frame a MapLibre custom layer draws in). */
export function localMetres(lngLat: readonly [number, number] | readonly number[], origin: readonly [number, number] | readonly number[]): [number, number] {
  const m = ML_CIRCUMFERENCE * Math.cos((origin[1] * Math.PI) / 180);
  return [(mercX(lngLat[0]) - mercX(origin[0])) * m, -(mercY(lngLat[1]) - mercY(origin[1])) * m];
}

/** The close-up shows for this camera: its share (0 when the camera is not over the anchor's paving). */
export function closeupShare(cam: readonly number[] | undefined, c: { look: CloseupLook; anchor: [number, number] } | null): number {
  if (!c || !cam || cam.length < 3) return 0;
  const a = closeupAlpha(cam[2], c.look);
  if (a <= 0) return 0;
  const [x, y] = localMetres(cam, c.anchor);
  return a * (1 - smooth(CLOSEUP_REACH_M.whole, CLOSEUP_REACH_M.gone, Math.hypot(x, y)));
}

export type V3 = [number, number, number];
export interface CloseupPose {
  /** The eye, in metres east / north / up of the anchor on the ground. */
  eye: V3;
  /** The camera's axes (unit): to the right of the frame, up the frame, into the frame. */
  right: V3; up: V3; fwd: V3;
  /** The tangents of the frame's half angles (x, y) and the frame centre's offset from the view's axis in them. */
  tan: [number, number]; shift: [number, number];
  /** The eye's distance from the view's centre and the ground metres per frame pixel there. */
  distance: number; mpp: number;
}

export function closeupPose(cam: readonly number[], anchor: readonly [number, number], frame: { w: number; h: number; zoom?: number; mapH?: number; offset?: [number, number]; fov?: number }): CloseupPose {
  const fov = frame.fov ?? MAP_FOV, mapH = frame.mapH ?? frame.h, th = Math.tan(fov / 2);
  const mpp = metresPerPixel(cam[1], frame.zoom ?? cam[2]);
  const distance = (mpp * mapH) / 2 / th;
  const b = (cam[3] * Math.PI) / 180, p = (cam[4] * Math.PI) / 180;
  const [tx, ty] = localMetres(cam, anchor);
  const sp = Math.sin(p), cp = Math.cos(p), sb = Math.sin(b), cb = Math.cos(b);
  const fwd: V3 = [sb * sp, cb * sp, -cp], right: V3 = [cb, -sb, 0];
  const up: V3 = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  const ty2 = (th * frame.h) / mapH, perPx = th / (mapH / 2), off = frame.offset ?? [0, 0];
  return { eye: [tx - fwd[0] * distance, ty - fwd[1] * distance, -fwd[2] * distance], right, up, fwd, tan: [(ty2 * frame.w) / frame.h, ty2], shift: [off[0] * perPx, -off[1] * perPx], distance, mpp };
}

/** Where a frame point (ndc, -1..1, y up) of a pose meets the ground, in the anchor's metres; null above the horizon. */
export function groundUnder(pose: CloseupPose, nx: number, ny: number): [number, number] | null {
  const a = nx * pose.tan[0] + pose.shift[0], c = ny * pose.tan[1] + pose.shift[1];
  const d = [0, 1, 2].map((i) => pose.fwd[i] + a * pose.right[i] + c * pose.up[i]);
  if (d[2] >= -1e-6) return null;
  const t = -pose.eye[2] / d[2];
  return [pose.eye[0] + d[0] * t, pose.eye[1] + d[1] * t];
}

/** The anchor's place in the mapped paving's sett grid (metres, within one period: a sett across, two rows up, the
 *  rows being staggered by half a sett), so the close-up's stones lie on the map's; [0, 0] without a mapped origin. */
export function settPhase(anchor: readonly [number, number], pavingOrigin: readonly [number, number] | null): [number, number] {
  if (!pavingOrigin) return [0, 0];
  const [x, y] = localMetres(anchor, pavingOrigin), mod = (v: number, m: number) => ((v % m) + m) % m;
  return [mod(x, SETT_M), mod(y, 2 * SETT_M)];
}

/** The mapped paving's origin (three/paving-layer.ts sets it when it builds: its local frame's centre). */
let pavingOrigin: [number, number] | null = null;
export const setPavingOrigin = (at: [number, number] | null) => { pavingOrigin = at; };
export const pavingOriginNow = () => pavingOrigin;

// The stones' layout: a tile of N x N setts that repeats, each sett with its own outline inside its cell (insets,
// a small turn), its tilt and height (setts never lie flat), its tone, wear and, for a few, a fine crack. Made here,
// with a seeded generator, and handed to the shader as three small textures: the same stones on every machine.
export const STONES = {
  n: 64,
  /** Half the least joint, and the most a side is set in further, as shares of the cell (0.11 m): joints of ~6 to 17 mm. */
  gap: 0.028, inset: 0.05,
  /** The most a sett is turned (radians), tilted (metres over half a sett), raised or sunk (metres). */
  turn: 0.05, tilt: 0.0034, lift: 0.003,
} as const;

export interface StoneLayout { n: number; a: Uint8Array; b: Uint8Array; c: Uint8Array }

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The tile of stones for a seed. Texture a: the four insets (left, right, bottom, top); b: tilt x, tilt y, lift, turn
 *  (0.5 = none); c: tone, warmth, wear, crack (0 = none, else its direction). The stones next to the anchor are set
 *  by hand so the 1:1 frame always holds a cracked sett and a worn one. */
export function stoneLayout(seed: number, n: number = STONES.n): StoneLayout {
  const rnd = mulberry32(seed), a = new Uint8Array(n * n * 4), b = new Uint8Array(n * n * 4), c = new Uint8Array(n * n * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < n * n; i++) {
    const o = i * 4;
    for (let k = 0; k < 4; k++) a[o + k] = byte(rnd() ** 1.5);
    // tilts and lift gathered round the middle (the sum of two), a few setts well out of line
    b[o] = byte((rnd() + rnd()) / 2); b[o + 1] = byte((rnd() + rnd()) / 2); b[o + 2] = byte((rnd() + rnd()) / 2); b[o + 3] = byte(rnd());
    c[o] = byte(rnd()); c[o + 1] = byte(rnd()); c[o + 2] = byte(0.25 + 0.75 * rnd());
    c[o + 3] = rnd() < 0.07 ? Math.max(1, byte(rnd())) : 0;
  }
  const at = (ix: number, iy: number) => ((((iy % n) + n) % n) * n + (((ix % n) + n) % n)) * 4;
  c[at(1, 1) + 3] = 96; c[at(1, 0) + 3] = 0; c[at(0, 0) + 3] = 0; c[at(0, 1) + 3] = 0;
  c[at(0, 0) + 2] = 242; c[at(-1, 1) + 2] = 230;
  return { n, a, b, c };
}

export interface Stone {
  /** The sett's outline in its cell (0..1 each way), before its turn. */
  x0: number; x1: number; y0: number; y1: number;
  tilt: [number, number]; lift: number; turn: number;
  tone: number; warmth: number; wear: number; crack: number | null;
}

/** The sett at a cell of the tile (wrapped), as the shader reads it. */
export function stoneOf(l: StoneLayout, ix: number, iy: number): Stone {
  const o = ((((iy % l.n) + l.n) % l.n) * l.n + (((ix % l.n) + l.n) % l.n)) * 4, f = (t: Uint8Array, k: number) => t[o + k] / 255;
  return {
    x0: STONES.gap + f(l.a, 0) * STONES.inset, x1: 1 - STONES.gap - f(l.a, 1) * STONES.inset,
    y0: STONES.gap + f(l.a, 2) * STONES.inset, y1: 1 - STONES.gap - f(l.a, 3) * STONES.inset,
    tilt: [(f(l.b, 0) * 2 - 1) * STONES.tilt, (f(l.b, 1) * 2 - 1) * STONES.tilt], lift: (f(l.b, 2) * 2 - 1) * STONES.lift, turn: (f(l.b, 3) * 2 - 1) * STONES.turn,
    tone: f(l.c, 0), warmth: f(l.c, 1), wear: f(l.c, 2), crack: l.c[o + 3] ? f(l.c, 3) * Math.PI : null,
  };
}

/** The cell of a ground point (metres in the sett grid: the anchor's metres plus settPhase), as the shader and the
 *  mapped paving find it: rows of SETT_M, every other row moved half a sett. */
export function cellOf(x: number, y: number): { ix: number; iy: number; fx: number; fy: number } {
  const qy = y / SETT_M, iy = Math.floor(qy), qx = x / SETT_M + (((iy % 2) + 2) % 2) * 0.5, ix = Math.floor(qx);
  return { ix, iy, fx: qx - ix, fy: qy - iy };
}
