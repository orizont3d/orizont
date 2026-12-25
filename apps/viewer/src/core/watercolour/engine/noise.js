// Hash-based value noise. Optional period makes it tile, which the paper texture needs.

function lattice(seed, ix, iy) {
  let h = seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);

export function valueNoise(seed, x, y, period = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = fade(x - x0), fy = fade(y - y0);
  let ax = x0, bx = x0 + 1, ay = y0, by = y0 + 1;
  if (period) {
    ax = ((ax % period) + period) % period; bx = ((bx % period) + period) % period;
    ay = ((ay % period) + period) % period; by = ((by % period) + period) % period;
  }
  const a = lattice(seed, ax, ay), b = lattice(seed, bx, ay);
  const c = lattice(seed, ax, by), d = lattice(seed, bx, by);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// fractal noise in [0, 1]
export function fbm(seed, x, y, octaves = 4, period = 0) {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(seed + o * 1013, x * f, y * f, period ? period * f : 0);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}
