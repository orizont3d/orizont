// Relief "as in QGIS": slope and aspect from the terrain tiles, by Horn's method (the one QGIS and GDAL use), coloured
// in classes, and the map's terrain as a wireframe. Pure maths here; the tiles are made in map/relief-tiles.ts. A
// tile's edge pixels repeat their neighbours (no neighbouring tile is read), so a faint seam can show at tile edges.
import { ASPECT_COLORS, FLAT, GEOMORPHONS, SLOPE_CLASSES, type RASTER_MODES } from './relief-classes';

/** Height in metres of a Terrarium pixel. */
export const terrariumHeight = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;

/** Metres per pixel of a Web Mercator tile `size` px wide at zoom z, at the latitude of tile row y's centre. */
export function tileMetresPerPixel(z: number, y: number, size: number): number {
  const n = Math.PI - (2 * Math.PI * (y + 0.5)) / 2 ** z;
  const lat = Math.atan(Math.sinh(n));
  return (40075016.686 * Math.cos(lat)) / (2 ** z * size);
}

/** The sky-view picture's search: the pixel distances looked at along each of the 8 directions (the largest is the radius). */
export const SVF_STEPS = [1, 2, 4, 8, 16];
export const SVF_DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

/** Slope (degrees) and aspect (degrees clockwise from north the slope faces; -1 = flat) of a height grid, Horn 3x3. */
export function slopeAspect(h: Float32Array, w: number, ht: number, cell: number): { slope: Float32Array; aspect: Float32Array } {
  const slope = new Float32Array(w * ht), aspect = new Float32Array(w * ht);
  const at = (x: number, y: number) => h[Math.min(ht - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
    const a = at(x - 1, y - 1), b = at(x, y - 1), c = at(x + 1, y - 1), d = at(x - 1, y), f = at(x + 1, y), g = at(x - 1, y + 1), i = at(x, y + 1), j = at(x + 1, y + 1);
    // dz/dx eastwards, dz/dy southwards (rows grow southwards).
    const dx = ((c + 2 * f + j) - (a + 2 * d + g)) / (8 * cell);
    const dy = ((g + 2 * i + j) - (a + 2 * b + c)) / (8 * cell);
    const k = y * w + x;
    slope[k] = (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI;
    // The downhill direction (the way the slope faces): minus the gradient; north = -y.
    aspect[k] = dx === 0 && dy === 0 ? -1 : ((Math.atan2(-dx, dy) * 180) / Math.PI + 360) % 360;
  }
  return { slope, aspect };
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const SLOPE_RGB = SLOPE_CLASSES.map(([d, c]) => [d, ...rgb(c)] as [number, number, number, number]);
const ASPECT_RGB = ASPECT_COLORS.map(rgb), FLAT_RGB = rgb(FLAT);

/** The coloured tile (RGBA) of a slope or aspect grid. */
export function colourise(values: Float32Array, kind: 'slope' | 'aspect'): Uint8ClampedArray {
  const out = new Uint8ClampedArray(values.length * 4);
  for (let k = 0; k < values.length; k++) {
    const v = values[k];
    const c = kind === 'slope' ? (SLOPE_RGB.find(([d]) => v < d) ?? SLOPE_RGB[SLOPE_RGB.length - 1]).slice(1)
      : v < 0 ? FLAT_RGB : ASPECT_RGB[Math.round(v / 45) % 8];
    out.set([c[0], c[1], c[2], 255], k * 4);
  }
  return out;
}

/** The hexagons' radius in pixels of the tile, and their stone colour. */
const HEX_PX = 9, HEX_RGB = [228, 222, 208];
const CS_CONCAVE = [44, 123, 182], CS_CONVEX = [200, 64, 44], WHITE = [255, 255, 255];

/** One CS pixel: `lap` the 4-neighbour Laplacian of the heights (positive = a hollow), the cell in metres, the slope in
 *  degrees. */
export function csColour(lap: number, cell: number, slopeDeg: number): number[] {
  const t = Math.max(-1, Math.min(1, (lap / (cell * cell)) * 400));
  const hue = t >= 0 ? lerp(WHITE, CS_CONCAVE, t) : lerp(WHITE, CS_CONVEX, -t);
  const dark = 1 - 0.65 * Math.min(1, slopeDeg / 45);
  return hue.map((c) => Math.round(c * dark));
}

export type ReliefKind = (typeof RASTER_MODES)[number];
const ROCK_RGB = [224, 214, 184];

const at = (h: Float32Array, w: number, ht: number, x: number, y: number) => h[Math.min(ht - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
const lerp = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, t))));

/** The contour interval for a zoom: 10 m close, coarser further out (a fifth of them drawn as index contours). */
export const contourInterval = (z: number) => (z >= 14 ? 10 : z >= 13 ? 20 : z >= 12 ? 50 : z >= 10 ? 100 : 200);
/** The same steps for the vector contours (maplibre-contour's thresholds), zoom: [contour, index contour]. */
export const contourThresholds = (): Record<number, [number, number]> => Object.fromEntries([9, 10, 12, 13, 14].map((z) => [z, [contourInterval(z), contourInterval(z) * 5]]));

/** The tile of one relief technique (RGBA, `w` x `ht`) from its heights; transparent where it draws nothing. */
export function renderRelief(kind: ReliefKind, h: Float32Array, w: number, ht: number, cell: number, z: number, origin: [number, number] = [0, 0]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * ht * 4);
  const put = (k: number, c: number[], a = 255) => out.set([c[0], c[1], c[2], a], k * 4);
  if (kind === 'slope' || kind === 'aspect') return colourise(slopeAspect(h, w, ht, cell)[kind], kind);
  if (kind === 'aspect-slope') {
    // Brewer's aspect-slope map: the hue says the direction, its strength the steepness (flat = grey).
    const { slope, aspect } = slopeAspect(h, w, ht, cell);
    for (let k = 0; k < slope.length; k++) put(k, aspect[k] < 0 ? FLAT_RGB : lerp(FLAT_RGB, ASPECT_RGB[Math.round(aspect[k] / 45) % 8], slope[k] / 30));
    return out;
  }
  if (kind === 'contours') {
    // A pixel is on a contour where its band (height / interval) differs from its right or lower neighbour's.
    const eq = contourInterval(z);
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const b = Math.floor(at(h, w, ht, x, y) / eq), r = Math.floor(at(h, w, ht, x + 1, y) / eq), d = Math.floor(at(h, w, ht, x, y + 1) / eq);
      if (b === r && b === d) continue;
      const index = Math.max(b, r, d) % 5 === 0;
      put(y * w + x, index ? [92, 64, 40] : [140, 104, 72], index ? 235 : 170);
    }
    return out;
  }
  if (kind === 'tri') {
    // Riley's terrain ruggedness: the mean height difference to the eight neighbours, in metres.
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const c = at(h, w, ht, x, y);
      let s = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += Math.abs(at(h, w, ht, x + i, y + j) - c);
      const tri = s / 8;
      put(y * w + x, lerp([255, 247, 236], [127, 0, 0], tri / 25), Math.round(60 + 195 * Math.min(1, tri / 25)));
    }
    return out;
  }
  if (kind === 'tpi') {
    // Topographic position: the height above the mean of a ring ~150 m around; ridges warm, valleys cool.
    const r = Math.max(2, Math.round(150 / cell));
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let j = -r; j <= r; j += Math.max(1, r >> 2)) for (let i = -r; i <= r; i += Math.max(1, r >> 2)) { if (i || j) { s += at(h, w, ht, x + i, y + j); n++; } }
      const tpi = at(h, w, ht, x, y) - s / n;
      put(y * w + x, tpi >= 0 ? lerp([245, 245, 245], [166, 97, 26], tpi / 30) : lerp([245, 245, 245], [1, 102, 144], -tpi / 30));
    }
    return out;
  }
  if (kind === 'tanaka') {
    // Tanaka's illuminated contours: grey steps by height, each contour white where it faces the light (north-west)
    // and dark where it turns away, as on Japanese relief maps.
    const eq = contourInterval(z), { aspect } = slopeAspect(h, w, ht, cell);
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x, v = at(h, w, ht, x, y), b = Math.floor(v / eq);
      const step = Math.round(90 + 110 * Math.min(1, Math.max(0, (b * eq) / 1500)));
      put(k, [step, step, step + 6]);
      if (b !== Math.floor(at(h, w, ht, x + 1, y) / eq) || b !== Math.floor(at(h, w, ht, x, y + 1) / eq)) {
        const lit = aspect[k] < 0 ? 0 : Math.cos(((aspect[k] - 315) * Math.PI) / 180);
        put(k, lit >= 0 ? lerp([step, step, step], [255, 255, 255], 0.4 + 0.6 * lit) : lerp([step, step, step], [20, 20, 30], 0.4 - 0.6 * lit));
      }
    }
    return out;
  }
  if (kind === 'svf') {
    // Sky view factor (openness): in 8 directions the highest horizon within ~16 pixels; the more sky a pixel sees,
    // the lighter (crests white, gorges dark). Limited to the tile itself (edges see more sky than they should).
    const steps = SVF_STEPS, dirs = SVF_DIRS;
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const c = at(h, w, ht, x, y);
      let sky = 0;
      for (const [dx, dy] of dirs) {
        let best = 0;
        for (const s0 of steps) {
          const xx = x + dx * s0, yy = y + dy * s0;
          if (xx < 0 || yy < 0 || xx >= w || yy >= ht) break;
          best = Math.max(best, Math.atan2(h[yy * w + xx] - c, s0 * cell * Math.hypot(dx, dy)));
        }
        sky += 1 - Math.sin(best);
      }
      const v = Math.round(255 * Math.min(1, Math.max(0, (sky / 8 - 0.6) / 0.4)));
      put(y * w + x, [v, v, v]);
    }
    return out;
  }
  if (kind === 'hachures') {
    // Hachures (after Imhof): short strokes down the slope every 6 px, longer and darker where steeper; nothing on
    // flat ground. Drawn into the tile as single-pixel lines.
    const { slope, aspect } = slopeAspect(h, w, ht, cell);
    for (let y = 3; y < ht; y += 6) for (let x = 3; x < w; x += 6) {
      const k = y * w + x;
      if (slope[k] < 3 || aspect[k] < 0) continue;
      const len = Math.min(6, 1.5 + slope[k] / 6), a = (aspect[k] * Math.PI) / 180, ink = Math.min(255, 90 + slope[k] * 5);
      const ex = Math.sin(a), ey = -Math.cos(a);
      for (let t = -len / 2; t <= len / 2; t += 0.5) {
        const px = Math.round(x + ex * t), py = Math.round(y + ey * t);
        if (px >= 0 && py >= 0 && px < w && py < ht) put(py * w + px, [70, 50, 30], ink);
      }
    }
    return out;
  }
  if (kind === 'swiss') {
    // Swiss shading (after Imhof and Jenny): a north-west hillshade over an aerial tint, bluish grey low down and warm
    // high up, its contrast growing with height.
    const { slope, aspect } = slopeAspect(h, w, ht, cell);
    const sunAlt = (45 * Math.PI) / 180;
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x, sl = (slope[k] * Math.PI) / 180, asp = aspect[k] < 0 ? 0 : (aspect[k] * Math.PI) / 180;
      const shade = Math.max(0, Math.cos(sl) * Math.sin(sunAlt) + Math.sin(sl) * Math.cos(sunAlt) * Math.cos(asp - (315 * Math.PI) / 180));
      const t = Math.min(1, Math.max(0, at(h, w, ht, x, y) / 1800));
      const base = lerp([184, 200, 208], [240, 230, 200], t);
      const kk = 1 - (0.35 + 0.35 * t) * (1 - shade / Math.sin(sunAlt + 1e-6));
      put(k, base.map((c) => Math.round(Math.min(255, c * Math.max(0.35, kk)))));
    }
    return out;
  }
  if (kind === 'rock') {
    // Bare rock by slope: steep ground shows as pale stone, fading in from 28 to 42 degrees; the rest stays clear so
    // the map's own colours show through. A reading of the slope, not a rock map.
    const { slope } = slopeAspect(h, w, ht, cell);
    for (let k = 0; k < slope.length; k++) {
      const t = Math.min(1, Math.max(0, (slope[k] - 28) / 14));
      if (t > 0) put(k, ROCK_RGB, Math.round(235 * t * t * (3 - 2 * t)));
    }
    return out;
  }
  if (kind === 'geomorphons') {
    // Geomorphons: in 8 directions, is the terrain within ~10 pixels higher (+), lower (-) or level (beyond a 1 degree
    // threshold)? The counts of higher and lower directions name the landform.
    const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], flat = Math.tan(Math.PI / 180);
    const rgbOf = GEOMORPHONS.map((g) => rgb(g.color)), idx = (id: string) => GEOMORPHONS.findIndex((g) => g.id === id);
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const c = at(h, w, ht, x, y);
      let hi = 0, lo = 0;
      for (const [dx, dy] of dirs) {
        let up = -Infinity, down = Infinity;
        for (let s0 = 1; s0 <= 10; s0++) {
          const xx = x + dx * s0, yy = y + dy * s0;
          if (xx < 0 || yy < 0 || xx >= w || yy >= ht) break;
          const g = (h[yy * w + xx] - c) / (s0 * cell * Math.hypot(dx, dy));
          up = Math.max(up, g); down = Math.min(down, g);
        }
        if (up === -Infinity) continue;
        if (up > flat && -down <= up) hi++; else if (down < -flat) lo++;
      }
      const id = hi === 0 && lo === 0 ? 'flat' : hi === 0 && lo >= 6 ? 'peak' : hi <= 1 && lo >= 5 ? 'ridge' : hi === 0 ? 'shoulder'
        : lo === 0 && hi >= 6 ? 'pit' : lo <= 1 && hi >= 5 ? 'valley' : lo === 0 ? 'footslope' : lo >= hi + 3 ? 'spur' : hi >= lo + 3 ? 'hollow' : 'slope';
      put(y * w + x, rgbOf[idx(id)]);
    }
    return out;
  }
  if (kind === 'hexes') {
    // The same heights as hexagons: a grid in the zoom's global pixels (so it runs on across tiles), each hexagon
    // one flat facet lit from the north-west by the slope at its centre, a thin darker edge; a low-poly reading.
    const R = HEX_PX, sq3 = Math.sqrt(3);
    const shadeAt = (cx: number, cy: number) => {
      const lx = Math.round(cx - origin[0]), ly = Math.round(cy - origin[1]);
      const dx = (at(h, w, ht, lx + 2, ly) - at(h, w, ht, lx - 2, ly)) / (4 * cell), dy = (at(h, w, ht, lx, ly + 2) - at(h, w, ht, lx, ly - 2)) / (4 * cell);
      const n = [-dx, dy, 1], len = Math.hypot(n[0], n[1], n[2]);
      return Math.max(0.25, Math.min(1, (n[0] * -0.5 + n[1] * 0.5 + n[2] * 0.707) / len / 0.85));
    };
    const cache = new Map<string, number>();
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const gx = x + origin[0], gy = y + origin[1];
      // Pointy-top axial rounding of the global pixel.
      const qf = (sq3 / 3 * gx - gy / 3) / R, rf = (2 / 3 * gy) / R;
      let q = Math.round(qf), r = Math.round(rf), s3 = Math.round(-qf - rf);
      const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s3 + qf + rf);
      if (dq > dr && dq > ds) q = -r - s3; else if (dr > ds) r = -q - s3;
      const cx = R * sq3 * (q + r / 2), cy = R * 1.5 * r;
      const key = `${q},${r}`;
      let sh = cache.get(key);
      if (sh === undefined) { sh = shadeAt(cx, cy); cache.set(key, sh); }
      const edge = Math.max(Math.abs(qf - q), Math.abs(rf - r), Math.abs(-qf - rf - (-q - r))) > 0.45;
      const k = (edge ? 0.78 : 1) * sh;
      put(y * w + x, HEX_RGB.map((c) => Math.round(c * k)));
    }
    return out;
  }
  if (kind === 'cs') {
    // The CS relief map (after Toshiyuki Shiwaku's CS map of the Nagano forest survey): the curvature in colour,
    // hollows and valleys blue, crests and ridges red, flat white, darkened by the slope (steeper = darker); no light
    // direction, so no slope is lost in a shadow.
    const { slope } = slopeAspect(h, w, ht, cell);
    for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x;
      put(k, csColour(at(h, w, ht, x + 1, y) + at(h, w, ht, x - 1, y) + at(h, w, ht, x, y + 1) + at(h, w, ht, x, y - 1) - 4 * at(h, w, ht, x, y), cell, slope[k]));
    }
    return out;
  }
  // curvature: the Laplacian of the heights; convex edges light, concave hollows dark (a line-art relief).
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
    const lap = (at(h, w, ht, x + 1, y) + at(h, w, ht, x - 1, y) + at(h, w, ht, x, y + 1) + at(h, w, ht, x, y - 1) - 4 * at(h, w, ht, x, y)) / (cell * cell);
    const v = Math.round(128 - Math.max(-1, Math.min(1, lap * 400)) * 127);
    put(y * w + x, [v, v, v]);
  }
  return out;
}
