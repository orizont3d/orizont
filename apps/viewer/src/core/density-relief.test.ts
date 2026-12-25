import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DENSITY_RELIEF, densityEnd, densityState, gridReach, lookForGrid, riseAtDistance, type DensityGrid } from './density-relief';
import { densityAt } from './video-timeline';
import type { Story } from './stories';

const look = { ...DENSITY_RELIEF, enabled: true, delay: 1, seconds: 4, reach: 7000, band: 1500, linesAt: 5.4, linesFade: 0.8 };

describe('the density relief rising from the centre', () => {
  it('holds the map flat through the delay, the centre still flat at the rise\'s first frame', () => {
    for (const u of [0, 0.5, 1]) {
      const s = densityState(u, look);
      expect(riseAtDistance(0, s.front, look.band)).toBe(0);
      expect(s.lines).toBe(0);
    }
  });

  it('lifts the centre first and the whole city by the end of the rise', () => {
    // Halfway through the rise (eased at both ends): the centre up, the city's edge still flat.
    const mid = densityState(3, look);
    expect(riseAtDistance(5000, mid.front, look.band)).toBe(0);
    expect(riseAtDistance(0, mid.front, look.band)).toBeGreaterThan(riseAtDistance(5000, mid.front, look.band));
    const end = densityState(5, look);
    for (const d of [0, 2000, 5000, 7000]) expect(riseAtDistance(d, end.front, look.band)).toBe(1);
  });

  it('starts slowly and lands slowly (eased at both ends)', () => {
    const f = (u: number) => densityState(u, look).front;
    expect(f(1.2) - f(1.1)).toBeLessThan(f(3.1) - f(3.0));
    expect(f(4.95) - f(4.85)).toBeLessThan(f(3.1) - f(3.0));
  });

  it('fades the 25 / 50 / 75 % lines in at linesAt, done by the end of the sequence', () => {
    expect(densityState(5.39, look).lines).toBe(0);
    expect(densityState(densityEnd(look), look).lines).toBe(1);
    expect(densityEnd(look)).toBeCloseTo(6.2);
    expect(densityState(9, { ...look, linesAt: 0 }).lines).toBe(0);
  });

  it('runs on the clip clock only in the step that asks for it', () => {
    const story = { steps: [{ duration: 6 }, { duration: 8, fx: { densityRelief: { enabled: true } } }, { duration: 5 }] } as unknown as Story;
    expect(densityAt(story, 3)).toBeNull();
    expect(densityAt(story, 8.5)).toBeCloseTo(2.5);
    expect(densityAt(story, 15)).toBeNull();
  });
});

describe("the front reaches the whole grid (Manhattan's north never rose)", () => {
  const read = (place: string) => { try { return JSON.parse(readFileSync(new URL(`../../../../data/${place}/density-grid.json`, import.meta.url), 'utf8')) as DensityGrid; } catch { return null; } };
  it('Cluj keeps its 8.5 km (its farthest place is closer); Manhattan reaches its farthest place, and every place has risen at the end', () => {
    const cluj = read('cluj-napoca'), ny = read('manhattan');
    if (!cluj || !ny) return; // the data is local (data/ is not in the repo)
    expect(gridReach(cluj)).toBeLessThan(DENSITY_RELIEF.reach);
    expect(lookForGrid(DENSITY_RELIEF, cluj).reach).toBe(DENSITY_RELIEF.reach);
    const look = lookForGrid(DENSITY_RELIEF, ny);
    expect(look.reach).toBeGreaterThan(19000);
    const end = densityState(densityEnd(look), look);
    expect(riseAtDistance(gridReach(ny), end.front, look.band)).toBe(1);
    // With the old reach the far north stayed flat.
    const old = densityState(densityEnd(DENSITY_RELIEF), DENSITY_RELIEF);
    expect(riseAtDistance(gridReach(ny), old.front, DENSITY_RELIEF.band)).toBe(0);
  });
});

