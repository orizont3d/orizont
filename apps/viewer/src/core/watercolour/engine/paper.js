// Cold-press paper and pigment granulation, as tileable textures generated from a seed.
import { fbm, valueNoise } from './noise.js';
import { mulberry32 } from './prng.js';

export const PAPER = [245, 238, 224];

export function paperPixels(seed, size) {
  const data = new Uint8ClampedArray(size * size * 4);
  const rng = mulberry32(seed);
  const cells = 6;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i / size) * cells, y = (j / size) * cells;
      const cloud = fbm(seed, x, y, 4, cells) - 0.5;
      const tooth = valueNoise(seed + 3, x * 14, y * 14, cells * 14) - 0.5;
      const grain = rng() - 0.5;
      const v = cloud * 7 + tooth * 9 + grain * 5;
      const k = (j * size + i) * 4;
      data[k] = PAPER[0] + v;
      data[k + 1] = PAPER[1] + v;
      data[k + 2] = PAPER[2] + v * 1.1;
      data[k + 3] = 255;
    }
  }
  return data;
}

// dark specks with alpha: settles into the paper tooth wherever there is pigment
export function granulePixels(seed, size) {
  const data = new Uint8ClampedArray(size * size * 4);
  const cells = 4;
  const rng = mulberry32(seed + 1);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i / size) * cells, y = (j / size) * cells;
      const tooth = valueNoise(seed + 3, x * 21, y * 21, cells * 21);
      const clump = fbm(seed + 8, x * 3, y * 3, 2, cells * 3);
      const a = Math.max(0, tooth * clump * 1.9 - 0.55) + (rng() < 0.012 ? 0.5 : 0);
      const k = (j * size + i) * 4;
      data[k] = 70; data[k + 1] = 66; data[k + 2] = 60;
      data[k + 3] = Math.min(255, a * 255);
    }
  }
  return data;
}

export function textureCanvas(env, pixels, size) {
  const c = env.createCanvas(size, size);
  const x = c.getContext('2d');
  const img = x.createImageData(size, size);
  img.data.set(pixels);
  x.putImageData(img, 0, 0);
  return c;
}
