// The sea of sound, its key states, colour and grid.
import { describe, expect, it } from 'vitest';
import { cloudCover } from './noise-volume';
import { cloudHeight, cellCentre, cellDb, columnHeight, fogCount, fogShare, histogram, KEY_HOURS, KEY_SHIFTS, keyShift, NOISE_VOLUME, readGrid, volumeColour } from './noise-volume';

describe('the key states of the day', () => {
  it('equal the state at its hour and mix monotonically between', () => {
    KEY_HOURS.forEach((h, i) => expect(keyShift(h)).toBeCloseTo(KEY_SHIFTS[i], 6));
    for (let i = 0; i < KEY_HOURS.length; i++) {
      const a = KEY_HOURS[i], b = KEY_HOURS[(i + 1) % KEY_HOURS.length], span = (b - a + 24) % 24;
      const vals = [0, 0.25, 0.5, 0.75, 1].map((k) => keyShift(a + span * k));
      const up = vals.every((v, j) => j === 0 || v >= vals[j - 1] - 1e-9), down = vals.every((v, j) => j === 0 || v <= vals[j - 1] + 1e-9);
      expect(up || down).toBe(true);
    }
    // The night is the quiet state; midnight lies between 23 and 8.
    expect(keyShift(23)).toBeLessThan(keyShift(13));
    expect(keyShift(3)).toBeGreaterThanOrEqual(Math.min(keyShift(23), keyShift(8)));
  });
});

describe('a cell', () => {
  it('adds its roads and rail as energies, the hour moving only the roads', () => {
    expect(cellDb(60, 60, 0)).toBeCloseTo(63.01, 2);
    expect(cellDb(60, -99, -10)).toBeCloseTo(50, 2);
    expect(cellDb(60, 70, -10)).toBeCloseTo(70.04, 2);
  });

  it('stands on its roof and rises with the dB', () => {
    expect(columnHeight(48, NOISE_VOLUME)).toBe(0);
    expect(columnHeight(70, NOISE_VOLUME)).toBe(66);
  });

  it('takes the street noise layer\'s colours at its stops', () => {
    expect(volumeColour(40)).toEqual(volumeColour(45));
    const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
    expect(hex(volumeColour(45))).toBe('#4bd1a0');
    expect(hex(volumeColour(72))).toBe('#e5484d');
    expect(hex(volumeColour(80))).toBe('#b4186b');
  });

  it('reads the int16 rows and their centres', () => {
    const rows = new Int16Array([2, 3, 95, 712, -990, 0, 0, 0, 500, 650]);
    const g = readGrid({ origin: [23, 46], kx: 76000, ky: 111320, cell: 25, count: 2 }, rows.buffer);
    expect([g.i[0], g.j[0], g.roof[0], g.road[0], g.other[0]].map((v) => Math.round(v * 10) / 10)).toEqual([2, 3, 9.5, 71.2, -99]);
    const [x, y] = cellCentre(g, 0);
    expect(x).toBeCloseTo(23 + 62.5 / 76000, 9);
    expect(y).toBeCloseTo(46 + 87.5 / 111320, 9);
    // 65 dB in the bin 64-66 (index 7), 71.2 dB in 70-72 (index 10).
    expect(histogram(g, 0, 50, 80, 2)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0]);
  });
});

describe('the fog of sound', () => {
  it('is dense where loud, empty where quiet, thinner at night', () => {
    expect(fogCount(48, NOISE_VOLUME)).toBe(0);
    expect(fogCount(70, NOISE_VOLUME)).toBe(4);
    expect(fogCount(250, NOISE_VOLUME)).toBe(24);
    expect(fogShare(70, 70, 48)).toBe(1);
    expect(fogShare(59, 70, 48)).toBeCloseTo(0.5, 6);
    expect(fogShare(40, 70, 48)).toBe(0);
  });
});

describe('the nonlinear peaks of the cloud', () => {
  it('rises 4.5 m per dB to 70 dB, three and a half times as steeply above', () => {
    expect(cloudHeight(45, NOISE_VOLUME)).toBe(0);
    expect(cloudHeight(70, NOISE_VOLUME)).toBe(112.5);
    expect(cloudHeight(80, NOISE_VOLUME)).toBeCloseTo(112.5 + 10 * 4.5 * 3.5, 6);
    expect(cloudHeight(60, { ...NOISE_VOLUME, cloudPeakX: 1 })).toBe(67.5);
  });
});

describe('the volumetric cloud', () => {
  it('covers a cell by its level only: none at 45 dB, full at 65, a tower from 72', () => {
    expect(cloudCover(45)).toBe(0);
    expect(cloudCover(55)).toBeCloseTo(0.5, 5);
    expect(cloudCover(65)).toBe(1);
    expect(cloudCover(71.9)).toBe(1);
    expect(cloudCover(72)).toBe(1);
    expect(cloudCover(60)).toBeGreaterThan(cloudCover(50));
  });
  it('is the default form, at half resolution, still (no drift) unless asked', () => {
    expect(NOISE_VOLUME.form).toBe('cloud');
    expect(NOISE_VOLUME.cumulusHalfRes).toBe(true);
    expect(NOISE_VOLUME.cumulusDrift).toBe(0);
    expect(NOISE_VOLUME.cumulusLightSteps).toBeGreaterThanOrEqual(4);
    expect(NOISE_VOLUME.cumulusLightSteps).toBeLessThanOrEqual(6);
  });
});
