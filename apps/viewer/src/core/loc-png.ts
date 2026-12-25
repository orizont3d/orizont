// A minimal PNG reader for the class tiles of the planet sets (core/loc-figures.ts): 8-bit palette, RGB or RGBA, no
// interlace. It gives, per pixel, the colour as 0xRRGGBB or -1 for a transparent pixel, so a class is read from the
// exact colour the pipeline painted (pipeline/planet_tiles.py), never from a browser's colour-managed canvas.
// PURE: bytes in, pixels out. No DOM, no fetch.
//
// What it refuses, and says why (null over wrong): a lossy format (JPEG, lossy WebP: a class would be smeared into
// its neighbours), a PNG with a half-transparent pixel (an antialiased or resampled edge), and anything it cannot
// read exactly (16-bit, interlaced, another size than the tile size).
import { unzlibSync } from 'fflate';

export type PngRefusal = 'lossy' | 'unsupported' | 'soft-alpha' | 'corrupt';
export interface PngPixels { size: number; key: Int32Array }
export type PngResult = { ok: true; pixels: PngPixels } | { ok: false; why: PngRefusal; detail: string };

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));

/** What a tile's bytes are, from the first bytes alone. */
export function tileFormat(b: Uint8Array): 'png' | 'jpeg' | 'webp-lossy' | 'webp-lossless' | 'unknown' {
  if (b.length >= 8 && SIG.every((v, i) => b[i] === v)) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 16 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const c = ascii(b, 12, 4);
    return c === 'VP8L' ? 'webp-lossless' : 'webp-lossy';   // VP8 and VP8X (which may carry VP8): not exact
  }
  return 'unknown';
}

const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Reads one square tile of `size` pixels. */
export function readPng(bytes: Uint8Array, size = 256): PngResult {
  const f = tileFormat(bytes);
  if (f === 'jpeg' || f === 'webp-lossy') return { ok: false, why: 'lossy', detail: f };
  if (f !== 'png') return { ok: false, why: 'unsupported', detail: f === 'webp-lossless' ? 'lossless WebP is not read here' : 'not a PNG' };
  let w = 0, h = 0, depth = 0, type = -1, interlace = 0;
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  let o = 8, ended = false;
  while (o + 12 <= bytes.length) {
    const len = u32(bytes, o), name = ascii(bytes, o + 4, 4), data = bytes.subarray(o + 8, o + 8 + len);
    if (o + 12 + len > bytes.length) return { ok: false, why: 'corrupt', detail: 'a chunk runs past the end' };
    if (name === 'IHDR') { w = u32(data, 0); h = u32(data, 4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (name === 'PLTE') plte = data;
    else if (name === 'tRNS') trns = data;
    else if (name === 'IDAT') idat.push(data);
    else if (name === 'IEND') { ended = true; break; }
    o += 12 + len;
  }
  if (!ended || !w || !idat.length) return { ok: false, why: 'corrupt', detail: 'no IHDR, IDAT or IEND' };
  if (w !== size || h !== size) return { ok: false, why: 'unsupported', detail: `${w}x${h}, not ${size}x${size}` };
  if (depth !== 8 || interlace !== 0 || ![2, 3, 6].includes(type)) return { ok: false, why: 'unsupported', detail: `bit depth ${depth}, colour type ${type}, interlace ${interlace}` };
  if (type === 3 && !plte) return { ok: false, why: 'corrupt', detail: 'a palette PNG without PLTE' };
  const bpp = type === 3 ? 1 : type === 2 ? 3 : 4;
  let raw: Uint8Array;
  try {
    const all = new Uint8Array(idat.reduce((n, c) => n + c.length, 0));
    let p = 0;
    for (const c of idat) { all.set(c, p); p += c.length; }
    raw = unzlibSync(all);
  } catch { return { ok: false, why: 'corrupt', detail: 'the image data does not inflate' }; }
  const stride = size * bpp;
  if (raw.length < (stride + 1) * size) return { ok: false, why: 'corrupt', detail: 'the image data is short' };
  const img = new Uint8Array(stride * size);
  for (let y = 0; y < size; y++) {
    const ft = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride, up = dst - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? img[dst + x - bpp] : 0, b = y ? img[up + x] : 0, c = y && x >= bpp ? img[up + x - bpp] : 0, v = raw[src + x];
      img[dst + x] = ft === 0 ? v : ft === 1 ? v + a : ft === 2 ? v + b : ft === 3 ? v + ((a + b) >> 1) : ft === 4 ? v + paeth(a, b, c) : -1;
    }
    if (ft > 4) return { ok: false, why: 'corrupt', detail: `filter ${ft}` };
  }
  const key = new Int32Array(size * size);
  if (type === 3) {
    const pal = new Int32Array(256).fill(-1);
    for (let i = 0; i < plte!.length / 3 && i < 256; i++) {
      const a = trns && i < trns.length ? trns[i] : 255;
      if (a === 255) pal[i] = (plte![i * 3] << 16) | (plte![i * 3 + 1] << 8) | plte![i * 3 + 2];
      else if (a !== 0) return { ok: false, why: 'soft-alpha', detail: `palette entry ${i} has alpha ${a}` };
    }
    for (let i = 0; i < key.length; i++) key[i] = pal[img[i]];
  } else {
    for (let i = 0; i < key.length; i++) {
      const j = i * bpp, a = type === 6 ? img[j + 3] : 255;
      if (a === 255) key[i] = (img[j] << 16) | (img[j + 1] << 8) | img[j + 2];
      else if (a === 0) key[i] = -1;
      else return { ok: false, why: 'soft-alpha', detail: `a pixel with alpha ${a}` };
    }
  }
  return { ok: true, pixels: { size, key } };
}
