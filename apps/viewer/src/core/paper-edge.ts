// The live map's edge dissolving into the paper. The painted map already has it: a fade field from the signed
// distance to the boundary plus fbm on two scales through a smoothstep, then a ragged, fairly crisp edge through
// that field. Here the same field, number for number, for the map the browser draws: a quad over the map in the
// engine's own paper (the same seed gives the same sheet as the watercolour's), so a step can pass from the live map
// to the painting without the edge moving. The boundary is a circle or a sheet in the frame; the field is fixed in
// the frame. Decorative: it hides map, it adds no data. Off by default; the look lives on a story step or a preset.

export interface PaperEdgeLook {
  enabled: boolean;
  /** The boundary inside which the map stays: a circle, or the frame's sheet with rounded corners. */
  shape: 'circle' | 'sheet';
  /** The boundary's centre, share of the frame (0.5, 0.5 = the middle), and its size: the circle's radius, or the
   *  sheet's half height, as a share of the frame's shorter half side (as fx.watercolour.radius). */
  cx: number; cy: number; radius: number;
  /** The paper's seed (as fx.watercolour.seed: the same seed, the same sheet). */
  seed: string;
  /** The paper's colour ('' = the engine's cold-press paper as it is; a hex tints the sheet towards it). */
  color: string;
  /** How much of the map the paper hides outside the edge (1: all of it). */
  opacity: number;
}

export const PAPER_EDGE: PaperEdgeLook = { enabled: false, shape: 'circle', cx: 0.5, cy: 0.5, radius: 0.8, seed: 'pen-and-paper', color: '', opacity: 1 };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** The look from a resolved fx object (fx.paperEdge over the defaults; nothing there: off). */
export function paperEdgeOf(fx: unknown): PaperEdgeLook {
  const d = isObj(fx) && isObj(fx.paperEdge) ? fx.paperEdge : {};
  const P = PAPER_EDGE;
  return {
    enabled: d.enabled === true,
    shape: d.shape === 'sheet' ? 'sheet' : 'circle',
    cx: num(d.cx, P.cx), cy: num(d.cy, P.cy),
    radius: Math.max(0.05, num(d.radius, P.radius)),
    seed: typeof d.seed === 'string' && d.seed ? d.seed : P.seed,
    color: typeof d.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.color) ? d.color : '',
    opacity: Math.min(1, Math.max(0, num(d.opacity, P.opacity))),
  };
}

// The engine's value noise (engine/noise.js), here in TypeScript so the shader's port can be held to it in a test.
/** The lattice hash: 32-bit integer arithmetic, 0..1. */
export function lattice(seed: number, ix: number, iy: number): number {
  let h = seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
export function valueNoise(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
  const a = lattice(seed, x0, y0), b = lattice(seed, x0 + 1, y0), c = lattice(seed, x0, y0 + 1), d = lattice(seed, x0 + 1, y0 + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(seed: number, x: number, y: number, octaves: number): number {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) { sum += amp * valueNoise(seed + o * 1013, x * f, y * f); norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}
export const smoothstep = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The signed distance to the look's boundary (negative inside), at (x, y) from the frame's centre in the frame's own
 *  units (x right, y up), for a frame `w` by `h`. */
export function boundaryDistance(look: Pick<PaperEdgeLook, 'shape' | 'cx' | 'cy' | 'radius'>, x: number, y: number, w: number, h: number): number {
  const half = Math.min(w, h) / 2, r = look.radius * half;
  // The look's cy counts from the frame's top (as fx.watercolour's); y here grows up.
  const px = x - (look.cx - 0.5) * w, py = y - (0.5 - look.cy) * h;
  if (look.shape === 'circle') return Math.hypot(px, py) - r;
  // The sheet: the frame's own proportions, its half height (or half width, the shorter) `r`, corners rounded by 8 %.
  const hx = r * (w / Math.min(w, h)), hy = r * (h / Math.min(w, h)), k = r * 0.08;
  const qx = Math.abs(px) - (hx - k), qy = Math.abs(py) - (hy - k);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - k;
}

/** The engine's fade field: 1 = the full map, 0 = bare paper; `d` the signed distance to the boundary, `vw` the
 *  frame's width, both in the units of x and y (engine/scene.js `fade`, the same numbers). */
export function fadeAt(d: number, x: number, y: number, vw: number, seed: number): number {
  const n1 = fbm(seed + 5, x / (vw * 0.12), y / (vw * 0.12), 3) - 0.5;
  const n2 = fbm(seed + 9, x / (vw * 0.03), y / (vw * 0.03), 2) - 0.5;
  return 1 - smoothstep(vw * 0.015, vw * 0.15, d + n1 * vw * 0.16 + n2 * vw * 0.035);
}

/** The painting's real edge through the fade field: ragged and fairly crisp, as a wash ends (engine/scene.js `edge`). */
export function edgeAt(d: number, x: number, y: number, vw: number, seed: number): number {
  const hf = fbm(seed + 41, x / (vw * 0.012), y / (vw * 0.012), 3) - 0.5;
  return smoothstep(0.4, 0.6, fadeAt(d, x, y, vw, seed) + hf * 0.42);
}

/** How much paper lies over the map at a point of the frame (0 = the map, `opacity` = the paper). */
export function paperCover(look: PaperEdgeLook, x: number, y: number, w: number, h: number, seed: number): number {
  return (1 - edgeAt(boundaryDistance(look, x, y, w, h), x, y, w, seed)) * look.opacity;
}

/** The paper tile's size for a frame `w` pixels wide, as the engine sizes its own (engine/render.js prepareEnv). */
export const paperTile = (w: number): number => Math.max(64, Math.round((384 * w) / 1600));

/** The same field in GLSL (WebGL 2: the hash in unsigned 32-bit arithmetic, as the engine's Math.imul); `p` from the
 *  frame's centre in pixels, `uFrame` the frame's size, `uSeed` the engine's seed. */
export const PAPER_EDGE_GLSL = /* glsl */ `
uint peU(int v) { return v >= 0 ? uint(v) : (0u - uint(-v)); }
float peLattice(uint seed, int ix, int iy) {
  uint h = seed ^ (peU(ix) * 374761393u) ^ (peU(iy) * 668265263u);
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  return float(h) / 4294967296.0;
}
float peNoise(uint seed, vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  int x0 = int(i.x), y0 = int(i.y);
  float a = peLattice(seed, x0, y0), b = peLattice(seed, x0 + 1, y0), c = peLattice(seed, x0, y0 + 1), d = peLattice(seed, x0 + 1, y0 + 1);
  return a + (b - a) * f.x + (c - a) * f.y + (a - b - c + d) * f.x * f.y;
}
float peFbm(uint seed, vec2 p, int octaves) {
  float sum = 0.0, amp = 0.5, norm = 0.0, f = 1.0;
  for (int o = 0; o < 3; o++) {
    if (o >= octaves) break;
    sum += amp * peNoise(seed + uint(o) * 1013u, p * f); norm += amp; amp *= 0.5; f *= 2.0;
  }
  return sum / norm;
}
float peDistance(vec2 p) {
  float half_ = min(uFrame.x, uFrame.y) * 0.5, r = uRadius * half_;
  vec2 q = p - (uCentre - 0.5) * uFrame;
  if (uSheet < 0.5) return length(q) - r;
  vec2 hs = r * uFrame / min(uFrame.x, uFrame.y);
  float k = r * 0.08;
  vec2 e = abs(q) - (hs - k);
  return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - k;
}
float peEdge(vec2 p) {
  float vw = uFrame.x, d = peDistance(p);
  float n1 = peFbm(uSeed + 5u, p / (vw * 0.12), 3) - 0.5;
  float n2 = peFbm(uSeed + 9u, p / (vw * 0.03), 2) - 0.5;
  float fade = 1.0 - smoothstep(vw * 0.015, vw * 0.15, d + n1 * vw * 0.16 + n2 * vw * 0.035);
  float hf = peFbm(uSeed + 41u, p / (vw * 0.012), 3) - 0.5;
  return smoothstep(0.4, 0.6, fade + hf * 0.42);
}`;
