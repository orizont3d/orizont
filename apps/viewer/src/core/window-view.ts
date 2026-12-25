// The relief is data (the place's terrain tiles, read by core/sight-profile.ts groundReader): a low-poly heightfield
// around a real eye point, seen toward the hills. Everything else is drawn, not measured: the sky, the sun, the
// colors, the haze, the vertical exaggeration, the eye's lift and the view's tilt toward the table's camera. It is
// baked once on the CPU into a panorama (azimuth across, elevation up), the way a baked texture carries a whole
// scene's light: each column walks away from the eye, front to back, and paints the facet it meets as high as that
// facet stands on the eye's horizon; the farther a facet, the more of the sky's own color it takes (aerial
// perspective). The window's shader then looks the panorama up by the ray from the camera through the pane, so the
// landscape moves behind the frame as a far thing does. No render target, no pass. Pure: no map, no clock, no
// random.

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / Math.max(1e-9, b - a)); return t * t * (3 - 2 * t); };
const RAD = Math.PI / 180;
type Rgb = [number, number, number];
const lin = (hex: string): Rgb => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as Rgb;
const srgb8 = (v: number) => { const c = clamp01(v); return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); };
const mix3 = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** `fx.tasteRelief.scene.view`: the landscape behind the window. */
export const WINDOW_VIEW = {
  enabled: true,
  /** The eye: [lng, lat] of a real place (the default: the belvedere on Cetatuia hill, Cluj-Napoca) and its lift over
   *  the ground there (m; drawn: a room that high). */
  eye: [23.5821454, 46.7736174] as [number, number],
  eyeHeight: 35,
  /** The window's axis (degrees clockwise from north; 200 = south-southwest, over the city toward the Feleac hills)
   *  and how wide the panorama is around it (degrees). */
  look: 200,
  span: 110,
  /** The panorama's lowest and highest elevation (degrees from the eye's horizon). */
  low: -26,
  high: 22,
  /** How far the relief is read (m) and the facets' size (m): a low-poly model. */
  reach: 16000,
  cell: 220,
  /** Drawn: the relief's heights over the eye's own ground multiplied by this, so the hills read in a small window. */
  exaggeration: 2.2,
  /** Drawn: the view tipped up toward the table's camera (degrees), so the horizon stands in the window when the
   *  camera looks down at the table. */
  tilt: 12,
  /** Drawn: where the sun sets (degrees clockwise from north, degrees over the horizon). */
  sunAzimuth: 238,
  sunElevation: 3,
  /** Drawn: the distance (m) over which a facet takes about two thirds of the sky's color. */
  haze: 6500,
};
export type WindowViewLook = typeof WINDOW_VIEW;
/** The view of a step over the defaults, every value inside its range. */
export function windowViewLook(v: unknown): WindowViewLook {
  const o = { ...WINDOW_VIEW, ...((v && typeof v === 'object' ? v : {}) as Partial<WindowViewLook>) };
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const eye = Array.isArray(o.eye) && o.eye.length === 2 && o.eye.every((c) => typeof c === 'number' && Number.isFinite(c)) ? [o.eye[0], o.eye[1]] as [number, number] : [...WINDOW_VIEW.eye] as [number, number];
  const low = num(o.low, -60, -2, WINDOW_VIEW.low);
  return {
    enabled: o.enabled !== false, eye, eyeHeight: num(o.eyeHeight, 2, 600, WINDOW_VIEW.eyeHeight), look: num(o.look, -360, 360, WINDOW_VIEW.look), span: num(o.span, 40, 180, WINDOW_VIEW.span),
    low, high: num(o.high, 4, 60, WINDOW_VIEW.high), reach: num(o.reach, 2000, 40000, WINDOW_VIEW.reach), cell: num(o.cell, 60, 1000, WINDOW_VIEW.cell), exaggeration: num(o.exaggeration, 1, 5, WINDOW_VIEW.exaggeration),
    tilt: num(o.tilt, 0, 40, WINDOW_VIEW.tilt), sunAzimuth: num(o.sunAzimuth, -360, 360, WINDOW_VIEW.sunAzimuth), sunElevation: num(o.sunElevation, -5, 30, WINDOW_VIEW.sunElevation), haze: num(o.haze, 500, 40000, WINDOW_VIEW.haze),
  };
}

/** The baked panorama: RGBA bytes in the display's own colors, row 0 the lowest elevation, column 0 the left edge. */
export interface WindowPanorama {
  w: number;
  h: number;
  data: Uint8Array;
  /** Whether the relief is in it (false: the sky alone, the tiles were not read; never a guessed hill). */
  relief: boolean;
  /** Per column, the highest elevation the relief reaches (degrees; `low` where there is none). */
  ridge: Float32Array;
}

// the drawn sunset (linear light): the sky from the horizon up, the side away from the sun cooler, the land in dusk
const SKY_HORIZON = lin('#FBC784'), SKY_FAR = lin('#D9B0A6'), SKY_MID = lin('#EBAE94'), SKY_HIGH = lin('#7C86AE'), SUN_GLOW: Rgb = [1.0, 0.62, 0.28], LAND = lin('#59603F'), LAND_SUN: Rgb = [1.25, 0.92, 0.6], LAND_SKY: Rgb = [0.5, 0.48, 0.6];
/** The angle between two directions given as azimuth and elevation (degrees). */
const apart = (az: number, el: number, az2: number, el2: number) => Math.acos(Math.min(1, Math.max(-1, Math.sin(el * RAD) * Math.sin(el2 * RAD) + Math.cos(el * RAD) * Math.cos(el2 * RAD) * Math.cos((az - az2) * RAD)))) / RAD;
/** The drawn sky at an azimuth and an elevation (degrees), linear light. At or under the horizon: the horizon's own haze. */
export function sunsetSky(v: WindowViewLook, az: number, el: number): Rgb {
  const off = Math.abs(((az - v.sunAzimuth + 540) % 360) - 180), e = Math.max(0, el);
  const horizon = mix3(SKY_HORIZON, SKY_FAR, sstep(15, 95, off));
  let c = mix3(mix3(horizon, SKY_MID, sstep(0, 9, e)), SKY_HIGH, sstep(6, 30, e));
  const g = apart(az, e, v.sunAzimuth, Math.max(0, v.sunElevation)), glow = 0.85 * Math.exp(-((g / 7) ** 2)) + 0.3 * Math.exp(-((g / 30) ** 2));
  c = [c[0] + glow * SUN_GLOW[0], c[1] + glow * SUN_GLOW[1], c[2] + glow * SUN_GLOW[2]];
  // the sun's own disc, when it is over the horizon
  if (v.sunElevation > 0 && apart(az, el, v.sunAzimuth, v.sunElevation) < 0.7) c = [1.6, 1.45, 1.1];
  return c;
}

/** The low-poly ground around the eye: heights (m, exaggerated over the eye's own ground) on a square grid of `cell`
 *  meters, x east, y north; null when the eye's own ground cannot be read. */
export function viewGround(heightAt: (lng: number, lat: number) => number, v: WindowViewLook): { n: number; z: Float32Array; eyeZ: number } | null {
  const ground = heightAt(v.eye[0], v.eye[1]);
  if (!Number.isFinite(ground)) return null;
  const n = 2 * Math.ceil(v.reach / v.cell) + 1, half = (n - 1) / 2, z = new Float32Array(n * n), kx = 111_320 * Math.cos(v.eye[1] * RAD), ky = 110_574;
  let read = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h = heightAt(v.eye[0] + ((i - half) * v.cell) / kx, v.eye[1] + ((j - half) * v.cell) / ky);
    // a hole in the tiles lies at the eye's own level (flat, never a guessed hill)
    if (Number.isFinite(h)) read++;
    z[j * n + i] = Number.isFinite(h) ? ground + (h - ground) * v.exaggeration : ground;
  }
  return read > 0.5 * n * n ? { n, z, eyeZ: ground + v.eyeHeight } : null;
}

/** The panorama of a view: the drawn sky, and in front of it the relief as flat facets (when `heightAt` reads it).
 *  `w` x `h` texels over `span` degrees across and `low`..`high` up. */
export function bakeWindowView(heightAt: ((lng: number, lat: number) => number) | null, v: WindowViewLook, w = 1024, h = 400): WindowPanorama {
  const data = new Uint8Array(w * h * 4), ridge = new Float32Array(w).fill(v.low), g = heightAt ? viewGround(heightAt, v) : null;
  const elOf = (y: number) => v.low + ((y + 0.5) / h) * (v.high - v.low), azOf = (x: number) => v.look + ((x + 0.5) / w - 0.5) * v.span;
  const put = (x: number, y: number, c: Rgb) => { const o = (y * w + x) * 4; data[o] = srgb8(c[0]); data[o + 1] = srgb8(c[1]); data[o + 2] = srgb8(c[2]); data[o + 3] = 255; };
  // the light on the land: the low sun (never lower than 9 degrees for the shading, or every slope is black) and the sky
  const se = Math.max(9, v.sunElevation) * RAD, sun: Rgb = [Math.sin(v.sunAzimuth * RAD) * Math.cos(se), Math.cos(v.sunAzimuth * RAD) * Math.cos(se), Math.sin(se)];
  for (let x = 0; x < w; x++) {
    const az = azOf(x), dx = Math.sin(az * RAD), dy = Math.cos(az * RAD), haze = sunsetSky(v, az, 0);
    for (let y = 0; y < h; y++) put(x, y, sunsetSky(v, az, elOf(y)));
    if (!g) continue;
    const half = ((g.n - 1) / 2) * v.cell;
    let top = 0;
    for (let d = Math.max(40, 0.3 * v.cell); d < v.reach && top < h; d += Math.max(5, 0.004 * d)) {
      const gx = (d * dx + half) / v.cell, gy = (d * dy + half) / v.cell, i = Math.floor(gx), j = Math.floor(gy);
      if (i < 0 || j < 0 || i >= g.n - 1 || j >= g.n - 1) break;
      const fx = gx - i, fy = gy - j, a = j * g.n + i, h00 = g.z[a], h10 = g.z[a + 1], h01 = g.z[a + g.n], h11 = g.z[a + g.n + 1];
      // the cell's two flat facets
      const low = fx + fy < 1, sx = (low ? h10 - h00 : h11 - h01) / v.cell, sy = (low ? h01 - h00 : h11 - h10) / v.cell, z = low ? h00 + (h10 - h00) * fx + (h01 - h00) * fy : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fy);
      const el = Math.atan2(z - g.eyeZ, d) / RAD, to = Math.min(h, Math.floor(((el - v.low) / (v.high - v.low)) * h) + 1);
      if (to <= top) continue;
      // (drawn: the facets' slopes are steepened for the shading alone, so each facet reads as its own plane)
      const tx = 2.5 * sx, ty = 2.5 * sy, nl = Math.hypot(tx, ty, 1), lit = Math.max(0, (-tx * sun[0] - ty * sun[1] + sun[2]) / nl), up = 1 / nl;
      const far = 1 - Math.exp(-d / v.haze);
      const amb = 0.4 * up, key = 2.6 * lit;
      const c = mix3([LAND[0] * (amb * LAND_SKY[0] + key * LAND_SUN[0]), LAND[1] * (amb * LAND_SKY[1] + key * LAND_SUN[1]), LAND[2] * (amb * LAND_SKY[2] + key * LAND_SUN[2])], [0.9 * haze[0], 0.9 * haze[1], 0.9 * haze[2]], far);
      for (let y = top; y < to; y++) put(x, y, c);
      top = to; ridge[x] = Math.max(ridge[x], el);
    }
  }
  return { w, h, data, relief: !!g, ridge };
}

/** Where a ray lands in the panorama: `d` the unit ray from the camera (x east, y north, z up), `f` the unit vector
 *  from the room through the wall (x east, y north). The view is tipped up by `tilt` about the wall's own horizontal
 *  line. [u, v] in 0..1 (clamped at the panorama's edges). The same numbers as WINDOW_VIEW_GLSL. */
export function windowViewUv(d: readonly [number, number, number], f: readonly [number, number], v: Pick<WindowViewLook, 'span' | 'low' | 'high' | 'tilt'>): [number, number] {
  const fw = d[0] * f[0] + d[1] * f[1], rt = d[0] * f[1] - d[1] * f[0], c = Math.cos(v.tilt * RAD), s = Math.sin(v.tilt * RAD);
  const f2 = fw * c - d[2] * s, z2 = fw * s + d[2] * c;
  const az = Math.atan2(rt, f2) / RAD, el = Math.asin(Math.min(1, Math.max(-1, z2))) / RAD;
  return [clamp01(0.5 + az / v.span), clamp01((el - v.low) / (v.high - v.low))];
}
export const WINDOW_VIEW_GLSL = /* glsl */ `
uniform sampler2D uPano; uniform float uPanoOn; uniform vec4 uPanoA; uniform vec3 uPanoB;
/** core/window-view.ts windowViewUv: d the unit ray from the camera. uPanoA span, low, high, tilt (radians); uPanoB the wall's f.xy. */
vec3 windowView(vec3 d) {
  float fw = dot(d.xy, uPanoB.xy), rt = d.x * uPanoB.y - d.y * uPanoB.x, c = cos(uPanoA.w), s = sin(uPanoA.w);
  float f2 = fw * c - d.z * s, z2 = fw * s + d.z * c;
  vec2 uv = vec2(0.5 + atan(rt, f2) / uPanoA.x, (asin(clamp(z2, -1.0, 1.0)) - uPanoA.y) / (uPanoA.z - uPanoA.y));
  return texture2D(uPano, clamp(uv, 0.002, 0.998)).rgb;
}
`;
