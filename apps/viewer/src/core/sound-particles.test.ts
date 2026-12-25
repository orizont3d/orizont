// The sea of sound as a cloud of particles (core/sound-particles.ts, three/sound-fog-layer.ts). Coverage on the
// real Cluj-Napoca grid, the night to day animation, the field's determinism, reduced motion.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fxOf } from './fx';
import { cellDb, NOISE_VOLUME, readGrid, VOLUME_STOPS, type NoiseGrid } from './noise-volume';
import { hourShift } from './noise-waves';
import { soundCityLook } from './sound-city';
import { agitation, animProgress, animShift, buildParticles, cellLevelAt, cellsAtOrAbove, coveredCells, curl, drawOrder, fbm, FIELD_GLSL, latticeHash, levelAt, LOUDEST_SHIFT, nextBucket, orderBucket, particleMotion, particleShown, planParticles, readSoundAnim, shownAt, SOUND_PARTICLE_CAP, valueNoise } from './sound-particles';
import zgomot from '../../../../modules/zgomot/index';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const dir = join(root, 'data', 'cluj-napoca');
const real = existsSync(join(dir, 'noise-grid.bin'));
function realGrid(): NoiseGrid {
  const bin = readFileSync(join(dir, 'noise-grid.bin'));
  return readGrid(JSON.parse(readFileSync(join(dir, 'noise-grid.json'), 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer);
}

/** A small grid with the real one's shape: a loud street across quiet blocks, one cell by the railway, levels from
 *  exactly 50 dB up. */
function smallGrid(cols = 40, rows = 30): NoiseGrid {
  const rowsOut: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const d = Math.abs(j - 15), road = Math.max(50, 78 - d * 2.5 - latticeHash(i, j) * 2);
    rowsOut.push(i, j, 0, Math.round(road * 10), i === 7 && j === 3 ? 700 : -990);
  }
  return readGrid({ origin: [23.5, 46.7], kx: 76253, ky: 111320, cell: 25, count: cols * rows }, new Int16Array(rowsOut).buffer);
}

describe('coverage: every cell at or above 50 dB holds particles', () => {
  it.skipIf(!real)('on the real Cluj-Napoca grid: 100 % of the cells at or above 50 dB by day, and at every hour', () => {
    const g = realGrid();
    const plan = planParticles(g, NOISE_VOLUME), b = buildParticles(g, plan);
    const must = cellsAtOrAbove(g, 0), got = coveredCells(b, 0);
    const covered = must.filter((k) => got.has(k)).length;
    const night = shownAt(b, hourShift(3), NOISE_VOLUME), day = shownAt(b, hourShift(8), NOISE_VOLUME);
    console.log(`sea of sound, Cluj-Napoca: 03:00 ${night.shown} particles, mean ${night.meanRise.toFixed(1)} m; 08:00 ${day.shown} particles, mean ${day.meanRise.toFixed(1)} m`);
    expect(night.shown).toBeLessThan(day.shown * 0.75);
    expect(night.meanRise).toBeLessThan(day.meanRise);
    console.log(`sea of sound, Cluj-Napoca: ${g.count} cells, ${must.length} at or above 50 dB by day, ${covered} covered (${((100 * covered) / must.length).toFixed(1)} %); ${plan.total} particles (uncapped ${plan.wanted}, stacked ones kept at ${(plan.scale * 100).toFixed(0)} %)`);
    expect(must.length).toBe(101003);
    expect(covered).toBe(must.length);
    // The same at the hours of the day and the night: whatever is at or above 50 dB then shows a particle.
    for (const hour of [3, 8, 13, 17.5, 23]) {
      const shift = hourShift(hour), need = cellsAtOrAbove(g, shift), have = coveredCells(b, shift);
      expect(need.filter((k) => !have.has(k)).length, `hour ${hour}`).toBe(0);
    }
    // Every cell of the grid is in the plan, and the plan is the layer's one draw call under its cap.
    expect(plan.cells.length).toBe(g.count);
    expect(plan.total).toBeLessThanOrEqual(SOUND_PARTICLE_CAP * 1.02);
    expect(plan.total).toBeGreaterThan(SOUND_PARTICLE_CAP * 0.95);
  });

  it('on a grid with the real one\'s shape: all cells, cells at exactly 50 dB included', () => {
    const g = smallGrid(), b = buildParticles(g, planParticles(g, NOISE_VOLUME));
    const must = cellsAtOrAbove(g, 0), got = coveredCells(b, 0);
    expect(must.length).toBe(g.count);
    expect(must.every((k) => got.has(k))).toBe(true);
    expect(Math.min(...must.map((k) => cellDb(g.road[k], g.other[k], 0)))).toBeCloseTo(50, 6);
  });

  it('a cap thins every cell evenly and never empties one, even a cap smaller than the grid', () => {
    const g = smallGrid();
    const full = planParticles(g, NOISE_VOLUME, 1e9), capped = planParticles(g, NOISE_VOLUME, Math.round(full.total * 0.6)), tiny = planParticles(g, NOISE_VOLUME, 100);
    expect(full.scale).toBe(1);
    expect(capped.total).toBeLessThan(full.total);
    expect(Math.abs(capped.total - full.total * 0.6)).toBeLessThan(full.total * 0.05);
    for (const p of [full, capped, tiny]) {
      expect(p.cells.length).toBe(g.count);
      expect([...p.counts].every((c) => c >= 1)).toBe(true);
      expect(cellsAtOrAbove(g, 0).every((k) => coveredCells(buildParticles(g, p), 0).has(k))).toBe(true);
    }
    // Tiny: one particle each, over the cap rather than a hole.
    expect(tiny.total).toBe(g.count);
    // Evenly: under the cap the louder half of the cells still holds more than the quieter half.
    const byLevel = [...capped.cells].map((k, n) => [cellDb(g.road[k], g.other[k], 0), capped.counts[n]]).sort((a, c) => a[0] - c[0]);
    const half = byLevel.length / 2, sum = (a: number[][]) => a.reduce((s, x) => s + x[1], 0);
    expect(sum(byLevel.slice(half))).toBeGreaterThan(sum(byLevel.slice(0, half)));
  });

  it('more particles where louder, the covering one low and near its cell, the same on every build', () => {
    const g = smallGrid(), plan = planParticles(g, NOISE_VOLUME, 1e9), b = buildParticles(g, plan);
    const at = (i: number, j: number) => plan.counts[[...plan.cells].findIndex((k) => g.i[k] === i && g.j[k] === j)];
    expect(at(5, 15)).toBeGreaterThan(at(5, 2));
    for (let n = 0; n < b.count; n++) {
      if (b.rank[n] > 0) continue;
      const k = b.cell[n];
      expect(Math.abs(b.x[n] - (g.i[k] + 0.5) * g.cell)).toBeLessThanOrEqual(0.3 * g.cell + 1e-3);
      expect(b.u[n]).toBeLessThan(0.18);
    }
    const again = buildParticles(g, planParticles(g, NOISE_VOLUME, 1e9));
    expect(again.x).toEqual(b.x); expect(again.u).toEqual(b.u); expect(again.seed).toEqual(b.seed);
  });
});

describe('night to day', () => {
  it('levelAt: low from 23:00 to 03:00, rising to 08:00, on the illustrative hourly profile', () => {
    expect(levelAt(65, 3)).toBeLessThan(levelAt(65, 8) - 8);
    expect(levelAt(65, 23)).toBeCloseTo(levelAt(65, 3), 0);
    const up = [3, 4, 5, 6, 7, 8].map((h) => levelAt(65, h));
    expect(up.every((v, i) => i === 0 || v >= up[i - 1])).toBe(true);
    for (const h of [23, 0, 1, 2, 3]) expect(levelAt(65, h)).toBeLessThan(levelAt(65, 8) - 8);
    // A cell by the railway keeps the railway at night; a road cell falls with its roads.
    expect(cellLevelAt(60, 70, 3)).toBeGreaterThan(70);
    expect(cellLevelAt(60, -99, 3)).toBeCloseTo(levelAt(60, 3), 3);
  });

  it('the animation rises steadily from the night to the day: the shift, each cell\'s level, the particles shown and their height', () => {
    const anim = { from: 23, to: 8, seconds: 10 };
    const g = smallGrid(), b = buildParticles(g, planParticles(g, NOISE_VOLUME));
    const frames = Array.from({ length: 21 }, (_, i) => animShift(anim, animProgress(i * 0.5, anim.seconds)));
    expect(frames[0]).toBe(hourShift(23));
    expect(frames[20]).toBe(hourShift(8));
    expect(frames.every((v, i) => i === 0 || v >= frames[i - 1])).toBe(true);
    const states = frames.map((s) => shownAt(b, s, NOISE_VOLUME));
    expect(states.every((v, i) => i === 0 || v.shown >= states[i - 1].shown)).toBe(true);
    expect(states.every((v, i) => i === 0 || v.rise >= states[i - 1].rise)).toBe(true);
    // Few and low at night, dense and high by day.
    expect(states[0].shown).toBeLessThan(states[20].shown * 0.75);
    expect(states[0].meanRise).toBeLessThan(states[20].meanRise * 0.75);
    // Before its start and after its end it holds its ends.
    expect(animProgress(-3, 10)).toBe(0);
    expect(animProgress(99, 10)).toBe(1);
  });

  it('a stacked particle fades in at its rank, the covering one with its cell; nothing over the range', () => {
    expect(particleShown(0, 50, 70)).toBe(1);
    expect(particleShown(0, 48.4, 70)).toBe(0);
    expect(particleShown(0, 49.25, 70)).toBeCloseTo(0.5, 6);
    expect(particleShown(0.5, 55, 70)).toBe(0);
    expect(particleShown(0.5, 60, 70)).toBeCloseTo(0.5, 6);
    expect(particleShown(0.5, 66, 70)).toBe(1);
    expect(particleShown(0, 96, 99)).toBe(0);
    expect(particleShown(0, 60, 70, [62, 95])).toBe(0);
  });

  it('fx.soundCity { from, to, seconds } on a step reaches the cloud (the volumetric one, the particles only by name); the caps layer stays off', () => {
    expect(readSoundAnim({ from: 23, to: 8, seconds: 10 })).toEqual({ from: 23, to: 8, seconds: 10 });
    expect(readSoundAnim({ from: 23, to: 8 })).toEqual({ from: 23, to: 8, seconds: 10 });
    expect(readSoundAnim({ enabled: true })).toBeNull();
    expect(readSoundAnim(undefined)).toBeNull();
    // The volumetric cloud stays the look; the particles only by name.
    const theme = { ui: {}, fx: { soundCity: { from: 23, to: 8, seconds: 10 } } } as never;
    expect(fxOf(theme).noiseVolume.anim).toEqual({ from: 23, to: 8, seconds: 10 });
    expect(fxOf(theme).noiseVolume.form).toBe(NOISE_VOLUME.form);
    expect(NOISE_VOLUME.form).toBe('cloud');
    const parts = { ui: {}, fx: { soundCity: { from: 23, to: 8, seconds: 10, look: 'particles' } } } as never;
    expect(readSoundAnim({ from: 23, to: 8, look: 'particles' })).toEqual({ from: 23, to: 8, seconds: 10, look: 'particles' });
    expect(fxOf(parts).noiseVolume.form).toBe('fog');
    expect(soundCityLook(theme).enabled).toBe(false);
    // A form named in the same fx wins; without the option nothing changes.
    expect(fxOf({ ui: {}, fx: { soundCity: { from: 23, to: 8 }, noiseVolume: { form: 'cloud' } } } as never).noiseVolume.form).toBe('cloud');
    const plain = fxOf({ ui: {}, fx: {} } as never).noiseVolume;
    expect(plain.anim).toBeUndefined();
    expect(plain.form).toBe(NOISE_VOLUME.form);
  });
});

describe('the field that moves the particles', () => {
  it('the same clip second gives the same positions; another second, others', () => {
    const g = smallGrid(), b = buildParticles(g, planParticles(g, NOISE_VOLUME));
    const at = (t: number) => Array.from({ length: 200 }, (_, n) => particleMotion(b.x[n * 7], b.y[n * 7], b.u[n * 7], 68, t));
    expect(at(4.2)).toEqual(at(4.2));
    expect(at(4.2)).not.toEqual(at(4.3));
    expect(at(0).flat().every(Number.isFinite)).toBe(true);
  });

  it('reads no random number and no wall clock, here or in the layer', () => {
    for (const f of ['src/core/sound-particles.ts', 'src/three/sound-fog-layer.ts']) {
      const code = readFileSync(join(root, 'apps', 'viewer', f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(code, f).not.toMatch(/Math\.random|performance\.now|Date\.now|new Date/);
    }
  });

  it('value noise and fBm stay in [0, 1), are continuous, and the lattice hash spreads evenly', () => {
    let sum = 0, n = 0;
    for (let i = -40; i < 40; i++) for (let j = -40; j < 40; j++) { const h = latticeHash(i, j); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(1); sum += h; n++; }
    expect(sum / n).toBeGreaterThan(0.47); expect(sum / n).toBeLessThan(0.53);
    for (let k = 0; k < 300; k++) {
      const x = latticeHash(k, 1) * 50 - 25, y = latticeHash(k, 2) * 50 - 25, t = latticeHash(k, 3) * 30;
      const v = fbm(x, y, t);
      expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1);
      expect(Math.abs(fbm(x + 1e-4, y, t) - v)).toBeLessThan(1e-3);
      expect(Math.abs(valueNoise(x, y + 1e-4) - valueNoise(x, y))).toBeLessThan(1e-3);
    }
    // At a lattice point the noise is the hash there.
    expect(valueNoise(3, -2)).toBeCloseTo(latticeHash(3, -2), 12);
  });

  it('the flow is a curl: it neither gathers nor empties (its divergence is about zero)', () => {
    const e = 0.05;
    let div = 0, mag = 0;
    for (let k = 0; k < 200; k++) {
      const x = latticeHash(k, 5) * 30, y = latticeHash(k, 6) * 30;
      div += Math.abs((curl(x + e, y, 2)[0] - curl(x - e, y, 2)[0]) / (2 * e) + (curl(x, y + e, 2)[1] - curl(x, y - e, 2)[1]) / (2 * e));
      mag += Math.hypot(...curl(x, y, 2));
    }
    expect(mag / 200).toBeGreaterThan(0.2);
    expect(div / 200).toBeLessThan(0.25 * (mag / 200) / e / 4);
  });

  it('more agitated where louder, bounded, and still with reduced motion', () => {
    const mean = (db: number) => { let s = 0; for (let k = 0; k < 400; k++) { const m = particleMotion(latticeHash(k, 7) * 4000, latticeHash(k, 8) * 4000, 0.5, db, 3 + k * 0.01); s += Math.hypot(m[0], m[1]); } return s / 400; };
    expect(agitation(50)).toBe(0); expect(agitation(80)).toBe(1);
    expect(mean(80)).toBeGreaterThan(mean(65));
    expect(mean(65)).toBeGreaterThan(mean(52));
    for (let k = 0; k < 400; k++) {
      const m = particleMotion(latticeHash(k, 9) * 4000, latticeHash(k, 10) * 4000, latticeHash(k, 11), 85, k * 0.37);
      expect(Math.hypot(m[0], m[1])).toBeLessThan(90);
      expect(m[2]).toBeGreaterThan(0.7); expect(m[2]).toBeLessThan(1.3);
    }
    expect(particleMotion(1234, 567, 0.4, 80, 9.9, 0)).toEqual([0, 0, 1]);
  });

  it('reduced motion: the last (day) state from the first frame, nothing moving', () => {
    const anim = { from: 23, to: 8, seconds: 10 };
    for (const t of [0, 0.1, 5, 10, 60]) expect(animShift(anim, animProgress(t, anim.seconds, true))).toBe(hourShift(8));
    expect(animProgress(0, 0)).toBe(1);
  });

  it('the shader carries the same field (the hash constants, the octaves and the amplitudes of the mirror)', () => {
    for (const s of ['73856093u', '19349663u', '2246822519u', '3266489917u', 'vec2(0.31, 0.17)', '2.03', 'vec2(17.3, 9.1)', '3.0 + 15.0 * ag', '0.1 + 0.18 * ag', '/ 180.0', 'seconds * 0.45']) expect(FIELD_GLSL).toContain(s);
  });
});

describe('the look', () => {
  it('the same colour ramp as the street noise layer', () => {
    expect(zgomot.gradient!({} as never)).toMatchObject({ colors: VOLUME_STOPS.map(([, c]) => c), ticks: VOLUME_STOPS.map(([d]) => String(d)) });
  });

  it('draws far to near for the view\'s bearing, every particle once, and keeps its direction near a boundary', () => {
    const g = smallGrid(), b = buildParticles(g, planParticles(g, NOISE_VOLUME));
    for (const bucket of [0, 2, 5]) {
      const order = drawOrder(b, bucket), a = (bucket * 45 * Math.PI) / 180;
      expect(new Set(order).size).toBe(b.count);
      const depth = [...order].map((n) => Math.floor((b.x[n] * Math.sin(a) + b.y[n] * Math.cos(a)) / 25));
      expect(depth.every((d, i) => i === 0 || d <= depth[i - 1])).toBe(true);
      expect(drawOrder(b, bucket)).toEqual(order);
    }
    expect(orderBucket(-25)).toBe(7); expect(orderBucket(0)).toBe(0); expect(orderBucket(100)).toBe(2); expect(orderBucket(-180)).toBe(4);
    expect(nextBucket(-25, null)).toBe(7);
    expect(nextBucket(-20, 7)).toBe(7);
    expect(nextBucket(29, 0)).toBe(0);
    expect(nextBucket(31, 0)).toBe(1);
    expect(nextBucket(350, 0)).toBe(0);
  });

  it('the loudest hour of the profile is the evening peak', () => {
    expect(LOUDEST_SHIFT).toBe(hourShift(17.5));
    expect(LOUDEST_SHIFT).toBeGreaterThan(hourShift(8));
  });
});
