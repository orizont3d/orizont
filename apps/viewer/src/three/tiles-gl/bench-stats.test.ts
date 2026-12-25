import { describe, expect, it } from 'vitest';
import { FpsWindow, formatBytes, tilesetBase, wireBytes } from './bench-stats';

describe('wireBytes', () => {
  const base = 'http://localhost:5173/data/tiles3d/tower/';
  it('counts only the set\'s own requests, transferSize first, the encoded body for a cache hit', () => {
    const r = wireBytes([
      { name: `${base}tileset.json`, transferSize: 1200, encodedBodySize: 900 },
      { name: `${base}t_0.pnts`, transferSize: 0, encodedBodySize: 5000 },
      { name: 'http://localhost:5173/data/other.pmtiles', transferSize: 99999 },
      { name: `${base}t_1.pnts`, transferSize: 0, encodedBodySize: 0 },
    ], base);
    expect(r).toEqual({ bytes: 6200, requests: 3, opaque: 1 });
  });
});

describe('tilesetBase', () => {
  it('the folder of the tileset, query and hash dropped, relative urls resolved', () => {
    expect(tilesetBase('/data/tiles3d/tower/tileset.json?v=2#x', 'http://localhost:5173')).toBe('http://localhost:5173/data/tiles3d/tower/');
    expect(tilesetBase('https://example.org/a/b/root.json', 'http://localhost')).toBe('https://example.org/a/b/');
  });
});

describe('FpsWindow', () => {
  it('null before a full window, then the frames per second over it', () => {
    const w = new FpsWindow(1000);
    let last: number | null = null;
    for (let i = 0; i <= 30; i++) { last = w.tick(i * (1000 / 60)); if (i < 30) expect(last).toBeNull(); }
    for (let i = 31; i <= 120; i++) last = w.tick(i * (1000 / 60));
    expect(last).toBeCloseTo(60, 0);
  });
});

describe('formatBytes', () => {
  it('B, kB, MB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(45_300)).toBe('45 kB');
    expect(formatBytes(3_250_000)).toBe('3.3 MB');
  });
});
