// The gridded wind's files (core/wind-grid.ts): the PNG is read byte for byte (every filter), a byte scales back to
// km/h by the format's formula, the mask leaves a point without a value, a set that is not understood is refused,
// and the interpolation is bilinear in space and linear in time, null outside the lattice. The sets on disk (when the
// data folder has them) decode to the speeds and directions their own JSON lists. No browser, no network.
import { existsSync, readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildWindGrid, decodePng, fieldOf, frameFromPixels, frameOfHour, insideBy, sampleField, sampleFrame, unscale, windGridFramePath, windGridIndexPath, type WindGridFrameMeta, type WindGridIndex } from './wind-grid';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(kind: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length), dv = new DataView(out.buffer);
  dv.setUint32(0, body.length); for (let i = 0; i < 4; i++) out[4 + i] = kind.charCodeAt(i); out.set(body, 8);
  dv.setUint32(8 + body.length, crc(out.subarray(4, 8 + body.length)));
  return out;
}
/** A PNG from pixels, each row written with the filter asked for (0 none, 1 sub, 2 up, 3 average, 4 Paeth). */
function png(width: number, height: number, channels: 3 | 4, data: Uint8Array, filters: number[], split = false): Uint8Array {
  const stride = width * channels, raw = new Uint8Array((stride + 1) * height);
  for (let r = 0; r < height; r++) {
    const f = filters[r % filters.length]; raw[r * (stride + 1)] = f;
    for (let k = 0; k < stride; k++) {
      const x = data[r * stride + k], a = k >= channels ? data[r * stride + k - channels] : 0, b = r > 0 ? data[(r - 1) * stride + k] : 0, c = r > 0 && k >= channels ? data[(r - 1) * stride + k - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c), paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      raw[r * (stride + 1) + 1 + k] = (x - [0, a, b, (a + b) >> 1, paeth][f]) & 255;
    }
  }
  const head = new Uint8Array(13), dv = new DataView(head.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height); head[8] = 8; head[9] = channels === 3 ? 2 : 6;
  const z = new Uint8Array(deflateSync(raw)), cut = Math.floor(z.length / 2);
  const idat = split ? [chunk('IDAT', z.subarray(0, cut)), chunk('IDAT', z.subarray(cut))] : [chunk('IDAT', z)];
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), ...idat, chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const noise = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 73 + ((i * i) % 251) * 7) & 255);

describe('the PNG is read byte for byte', () => {
  it('every filter, RGB and RGBA, one or several data chunks', async () => {
    for (const channels of [3, 4] as const) for (const filters of [[0], [1], [2], [3], [4], [0, 1, 2, 3, 4]]) for (const split of [false, true]) {
      const data = noise(7 * 5 * channels), got = await decodePng(png(7, 5, channels, data, filters, split));
      expect([got.width, got.height, got.channels]).toEqual([7, 5, channels]);
      expect(Array.from(got.data)).toEqual(Array.from(data));
    }
  });
  it('refuses what is not an 8 bit RGB(A) PNG', async () => {
    await expect(decodePng(new Uint8Array([1, 2, 3]))).rejects.toThrow();
    const sixteen = png(2, 2, 3, noise(12), [0]); sixteen[8 + 8 + 8] = 16;
    await expect(decodePng(sixteen)).rejects.toThrow();
    const interlaced = png(2, 2, 3, noise(12), [0]); interlaced[8 + 8 + 12] = 1;
    await expect(decodePng(interlaced)).rejects.toThrow();
  });
});

const meta = (o: Partial<WindGridFrameMeta> = {}): WindGridFrameMeta => ({ id: 'a', hourLocal: 14, uMin: -10, uMax: 20, vMin: -5, vMax: 5, ...o });

describe('a byte is a wind speed', () => {
  it('value = min + byte / 255 x (max - min)', () => {
    expect(unscale(0, -10, 20)).toBe(-10);
    expect(unscale(255, -10, 20)).toBe(20);
    expect(unscale(51, -10, 20)).toBeCloseTo(-4, 10);
    expect(unscale(0, 3, 3)).toBe(3);
  });
  it('red is u, green is v, blue marks a point without a value', () => {
    const fr = frameFromPixels(meta(), { width: 2, height: 1, channels: 3, data: Uint8Array.from([255, 0, 0, 10, 20, 255]) })!;
    expect([fr.u[0], fr.v[0], fr.ok[0]]).toEqual([20, -5, 1]);
    expect([fr.u[1], fr.v[1], fr.ok[1]]).toEqual([0, 0, 0]);
    expect(fr.maxKmh).toBeCloseTo(Math.hypot(20, 5), 5);
    expect(frameFromPixels(meta({ uMax: Number.NaN }), { width: 1, height: 1, channels: 3, data: Uint8Array.from([0, 0, 0]) })).toBeNull();
  });
});

// A lattice of 4 x 3 points, 0.0625 degrees apart, and a frame from a function of the column and the row.
const LON = [23.5, 23.5625, 23.625, 23.6875], LAT = [46.875, 46.8125, 46.75];
const index = (frames: WindGridFrameMeta[], o: Partial<WindGridIndex> = {}): WindGridIndex => ({ unit: 'km/h', grid: { width: 4, height: 3, lon: LON, lat: LAT }, frames, ...o });
const toLocal = (lng: number, lat: number): [number, number] => [(lng - 23.59) * 76000, (lat - 46.77) * 111320];
function frame(fn: (i: number, j: number) => [number, number] | null, hourLocal = 14) {
  const n = 12, u = new Float32Array(n), v = new Float32Array(n), ok = new Uint8Array(n);
  let maxKmh = 0;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const w = fn(i, j); if (w) { u[j * 4 + i] = w[0]; v[j * 4 + i] = w[1]; ok[j * 4 + i] = 1; maxKmh = Math.max(maxKmh, Math.hypot(w[0], w[1])); } }
  return { meta: meta({ hourLocal, id: `h${hourLocal}` }), u, v, ok, maxKmh };
}
const fieldWith = (...frames: ReturnType<typeof frame>[]) => fieldOf(buildWindGrid(index(frames.map((f) => f.meta)), frames)!, toLocal);

describe('a set is checked before it is used', () => {
  it('refuses another unit, a lattice out of order, a frame of another size or a missing frame', () => {
    const f = frame(() => [1, 1]);
    expect(buildWindGrid(index([f.meta]), [f])).not.toBeNull();
    expect(buildWindGrid(index([f.meta], { unit: 'm/s' }), [f])).toBeNull();
    expect(buildWindGrid(index([f.meta], { grid: { width: 4, height: 3, lon: [...LON].reverse(), lat: LAT } }), [f])).toBeNull();
    expect(buildWindGrid(index([f.meta], { grid: { width: 4, height: 3, lon: LON, lat: [...LAT].reverse() } }), [f])).toBeNull();
    expect(buildWindGrid(index([f.meta], { grid: { width: 5, height: 3, lon: LON, lat: LAT } }), [f])).toBeNull();
    expect(buildWindGrid(index([f.meta, f.meta]), [f, null])).toBeNull();
    expect(buildWindGrid(index([f.meta]), [{ ...f, u: new Float32Array(3) }])).toBeNull();
    expect(buildWindGrid(null, [f])).toBeNull();
  });
});

describe('the field between the lattice points', () => {
  const out = [0, 0];
  it('is the value itself at a point and the mean of the four at the middle of a cell', () => {
    const f = fieldWith(frame((i, j) => [i * 10 + j, -i + 3 * j]));
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
      expect(sampleFrame(f, 0, f.xs[i], f.ys[j], out)).toBe(true);
      expect(out[0]).toBeCloseTo(i * 10 + j, 4); expect(out[1]).toBeCloseTo(-i + 3 * j, 4);
    }
    expect(sampleFrame(f, 0, (f.xs[1] + f.xs[2]) / 2, (f.ys[0] + f.ys[1]) / 2, out)).toBe(true);
    expect(out[0]).toBeCloseTo((10 + 20 + 11 + 21) / 4, 4);
    // A quarter of the way east and three quarters of the way south in the cell (2, 1).
    expect(sampleFrame(f, 0, f.xs[2] + 0.25 * (f.xs[3] - f.xs[2]), f.ys[1] + 0.75 * (f.ys[2] - f.ys[1]), out)).toBe(true);
    expect(out[0]).toBeCloseTo(20 + 2.5 + 1 + 0.75, 4);
  });
  it('keeps its rows the right way up: row 0 is the north', () => {
    const f = fieldWith(frame((_i, j) => [0, j === 0 ? 9 : 1]));
    expect(f.ys[0]).toBeGreaterThan(f.ys[2]);
    sampleFrame(f, 0, 0, f.ys[0], out); expect(out[1]).toBeCloseTo(9, 5);
    sampleFrame(f, 0, 0, f.ys[2], out); expect(out[1]).toBeCloseTo(1, 5);
  });
  it('has no value outside the lattice, and none where a neighbor has none', () => {
    const f = fieldWith(frame((i, j) => (i === 3 && j === 0 ? null : [5, 5])));
    out[0] = 77;
    expect(sampleFrame(f, 0, f.xs[0] - 1, 0, out)).toBe(false);
    expect(sampleFrame(f, 0, f.xs[3] + 1, 0, out)).toBe(false);
    expect(sampleFrame(f, 0, 0, f.ys[0] + 1, out)).toBe(false);
    expect(sampleFrame(f, 0, 0, f.ys[2] - 1, out)).toBe(false);
    expect(sampleFrame(f, 0, Number.NaN, 0, out)).toBe(false);
    // The cell whose corner is missing gives nothing; the one beside it does.
    expect(sampleFrame(f, 0, (f.xs[2] + f.xs[3]) / 2, (f.ys[0] + f.ys[1]) / 2, out)).toBe(false);
    expect(out[0]).toBe(77);
    expect(sampleFrame(f, 0, (f.xs[1] + f.xs[2]) / 2, (f.ys[0] + f.ys[1]) / 2, out)).toBe(true);
    expect(sampleFrame(f, 5, 0, 0, out)).toBe(false);
  });
  it('is linear between two hours and held at the ends', () => {
    const f = fieldWith(frame(() => [10, 0], 13), frame(() => [20, 4], 14));
    sampleField(f, 0, 0, 0, out); expect(out).toEqual([10, 0]);
    sampleField(f, 0.25, 0, 0, out); expect(out[0]).toBeCloseTo(12.5, 6); expect(out[1]).toBeCloseTo(1, 6);
    sampleField(f, 1, 0, 0, out); expect(out).toEqual([20, 4]);
    sampleField(f, -3, 0, 0, out); expect(out).toEqual([10, 0]);
    sampleField(f, 9, 0, 0, out); expect(out).toEqual([20, 4]);
    expect(sampleField(f, Number.NaN, 0, 0, out)).toBe(false);
    expect(frameOfHour(f.frames, 14)).toBe(1); expect(frameOfHour(f.frames, 3)).toBe(-1);
    expect(f.maxKmh).toBeCloseTo(Math.hypot(20, 4), 4);
  });
  it('knows how far inside the lattice a point is', () => {
    const f = fieldWith(frame(() => [1, 1]));
    expect(insideBy(f, f.xs[0], 0)).toBeCloseTo(0, 6);
    expect(insideBy(f, f.xs[0] - 10, 0)).toBeCloseTo(-10, 6);
    expect(insideBy(f, f.xs[0] + 250, (f.ys[0] + f.ys[2]) / 2)).toBeCloseTo(250, 6);
  });
});

describe('the paths of the files', () => {
  it('stay under data/wind-grid and take no other character', () => {
    expect(windGridIndexPath('cluj-napoca', 'spring-windy')).toBe('data/wind-grid/cluj-napoca/spring-windy/index.json');
    expect(windGridFramePath('cluj-napoca', '../x', '2026040811')).toBe('data/wind-grid/cluj-napoca/x/2026040811.png');
  });
});

// The sets written by the pipeline, when the data folder has them (it is not in the repository).
const ROOT = '../../data/wind-grid/cluj-napoca';
const SETS = ['winter-calm', 'spring-windy'].filter((s) => existsSync(`${ROOT}/${s}/index.json`));

describe.skipIf(!SETS.length)('the sets on disk', () => {
  it.each(SETS)('%s decodes to the speeds and the directions its own JSON lists, within half a step of the 8 bits', async (set) => {
    const idx = JSON.parse(readFileSync(`${ROOT}/${set}/index.json`, 'utf8')) as WindGridIndex;
    expect(idx.unit).toBe('km/h'); expect(idx.synthetic).toBe(false);
    expect(idx.attribution).toBe('Weather data by Open-Meteo.com'); expect(idx.license).toContain('CC BY 4.0'); expect(idx.tier).toBe('A');
    expect(idx.grid.step).toBe(0.0625); expect(typeof idx.resolutionKm).toBe('number');
    const frames = [];
    for (const m of idx.frames) {
      const px = await decodePng(new Uint8Array(readFileSync(`${ROOT}/${set}/${m.id}.png`)));
      expect([px.width, px.height]).toEqual([idx.grid.width, idx.grid.height]);
      const fr = frameFromPixels(m, px)!, doc = JSON.parse(readFileSync(`${ROOT}/${set}/${m.id}.json`, 'utf8')) as { speedKmh: (number | null)[]; dirFrom: (number | null)[]; uMin: number; uMax: number; vMin: number; vMax: number };
      expect([doc.uMin, doc.uMax, doc.vMin, doc.vMax]).toEqual([m.uMin, m.uMax, m.vMin, m.vMax]);
      const du = (m.uMax - m.uMin) / 255 / 2 + 1e-3, dv = (m.vMax - m.vMin) / 255 / 2 + 1e-3;
      for (let i = 0; i < fr.u.length; i++) {
        const s = doc.speedKmh[i], d = doc.dirFrom[i];
        if (s == null || d == null) { expect(fr.ok[i]).toBe(0); continue; }
        const to = ((d + 180) * Math.PI) / 180;
        expect(Math.abs(fr.u[i] - s * Math.sin(to))).toBeLessThanOrEqual(du);
        expect(Math.abs(fr.v[i] - s * Math.cos(to))).toBeLessThanOrEqual(dv);
      }
      frames.push(fr);
    }
    const grid = buildWindGrid(idx, frames)!;
    expect(grid).not.toBeNull();
    expect(grid.frames.map((f) => f.meta.hourLocal)).toEqual(Array.from({ length: 24 }, (_, h) => h));
    // The lattice is the model's own: every column and row a multiple of its step.
    for (const x of [...grid.lon, ...grid.lat]) expect(Math.abs(x / 0.0625 - Math.round(x / 0.0625))).toBeLessThan(1e-6);
  });
});
