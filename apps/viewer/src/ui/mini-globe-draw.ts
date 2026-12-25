// The mini-globe of the export and of the clip's ending: the start globe's skin (ui/globe-skin.ts, the same textures
// and recipe as three/space-shaders.ts) drawn once per clip as an orthographic disc centred on the place, with the
// place's marker. Lit by the real sun at `when`, or, without a moment, with the night face to the camera and a thin
// crescent (the same in every clip). Null when a texture cannot be read.
import { orthoInverse } from '../core/hud';
import { GLOBE_SEA_FLAG } from '../core/globe-sea-flag';
import { subsolarPoint, toUnitSphere } from '../three/globe-math';
import { GLOBE_LOOK, crescentSun, hexRgb, skinColour, type RGB } from './globe-skin';

interface Tex { w: number; h: number; data: Uint8ClampedArray }

async function read(url: string): Promise<Tex> {
  const img = await createImageBitmap(await (await fetch(url)).blob());
  const c = new OffscreenCanvas(img.width, img.height);
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  return { w: img.width, h: img.height, data: g.getImageData(0, 0, img.width, img.height).data };
}

/** Bilinear sample at a longitude / latitude (the textures are equirectangular, wrapping in longitude). 0-1. */
function sample(t: Tex, lng: number, lat: number, ch: number): number[] {
  const x = ((lng + 180) / 360) * t.w - 0.5, y = Math.min(t.h - 1, Math.max(0, ((90 - lat) / 180) * t.h - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const xa = ((x0 % t.w) + t.w) % t.w, xb = (xa + 1) % t.w, y1 = Math.min(t.h - 1, y0 + 1);
  const out: number[] = [];
  for (let k = 0; k < ch; k++) {
    const p = (xx: number, yy: number) => t.data[(yy * t.w + xx) * 4 + k];
    const top = p(xa, y0) + (p(xb, y0) - p(xa, y0)) * fx, bot = p(xa, y1) + (p(xb, y1) - p(xa, y1)) * fx;
    out.push((top + (bot - top) * fy) / 255);
  }
  return out;
}

export interface MiniGlobeOptions {
  /** The moment of the light; null = the night face to the camera. */
  when?: Date | null;
  warm?: string;
  rim?: string;
}

export async function miniGlobe(base: string, lng: number, lat: number, px: number, opts: MiniGlobeOptions = {}): Promise<OffscreenCanvas | null> {
  try {
    const [day, night, glow, water] = await Promise.all([read(`${base}textures/earth-day.jpg`), read(`${base}textures/night.jpg`), read(`${base}textures/earth-night-glow.jpg`), GLOBE_SEA_FLAG.enabled ? read(`${base}textures/earth-water.png`) : null]);
    const warm = hexRgb(opts.warm ?? GLOBE_LOOK.warm), rim = hexRgb(opts.rim ?? GLOBE_LOOK.rim);
    const s = opts.when ? subsolarPoint(opts.when) : crescentSun(lng, lat);
    const sun = toUnitSphere(s.lng, s.lat);
    const size = Math.max(16, Math.round(px));
    const out = new OffscreenCanvas(size, size);
    const g = out.getContext('2d')!;
    const im = g.createImageData(size, size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 2 - 1, y = 1 - ((j + 0.5) / size) * 2;
      const ll = orthoInverse(x, y, lng, lat);
      if (!ll) continue;
      const n = toUnitSphere(ll[0], ll[1]);
      const d = n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2];
      const mu = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const c = skinColour(sample(day, ll[0], ll[1], 3) as RGB, sample(night, ll[0], ll[1], 3) as RGB, sample(glow, ll[0], ll[1], 1)[0], d, mu, warm, rim, GLOBE_LOOK.lightsGlow, water ? sample(water, ll[0], ll[1], 1)[0] : 0);
      const o = (j * size + i) * 4;
      im.data[o] = c[0] * 255; im.data[o + 1] = c[1] * 255; im.data[o + 2] = c[2] * 255;
      // A soft edge, one pixel wide (no jagged limb).
      im.data[o + 3] = 255 * Math.min(1, (1 - Math.hypot(x, y)) * size * 0.5);
    }
    g.putImageData(im, 0, 0);
    // The place: the start globe's marker (warm core, sun contour). Half the size, as the start globe's city
    // dots: #ff6a00 in a warm halo.
    const r = Math.max(1.5, size * 0.015);
    const halo = g.createRadialGradient(size / 2, size / 2, r, size / 2, size / 2, r * 3.2);
    halo.addColorStop(0, 'rgba(255,106,0,0.55)'); halo.addColorStop(1, 'rgba(255,106,0,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(size / 2, size / 2, r * 3.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    g.fillStyle = '#ff6a00'; g.fill();
    return out;
  } catch {
    return null;
  }
}
