import { describe, expect, it } from 'vitest';
import { GRID_CAGE, gridCageOf, gridCageSegments } from './grid-cage';

describe('3D reference grid', () => {
  it('is off by default and completes a partial block', () => {
    expect(gridCageOf(undefined).enabled).toBe(false);
    expect(gridCageOf({ gridCage: { enabled: true, height: 100 } })).toMatchObject({ enabled: true, height: 100, half: GRID_CAGE.half });
  });
  it('keeps the grid to at most 40 cells a side and the half over 50 m', () => {
    const l = gridCageOf({ gridCage: { half: 1000, spacing: 10 } });
    expect(l.spacing).toBeGreaterThanOrEqual(50);
    expect(gridCageOf({ gridCage: { half: 1 } }).half).toBe(50);
  });
  it('draws (n+1) lines each way at the top, whole segments, all at the top height', () => {
    const s = gridCageSegments({ half: 500, spacing: 250, height: 300 }, 10);
    expect(s.length % 6).toBe(0);
    const topLines = [];
    for (let i = 0; i < s.length; i += 6) if (s[i + 2] === 310 && s[i + 5] === 310) topLines.push(i);
    expect(topLines.length).toBeGreaterThanOrEqual(10); // 5 + 5 grid lines, plus ticks at the top of the posts
    expect(s.some((v, i) => i % 3 === 2 && v === 10)).toBe(true); // the posts stand on the ground
  });
  it('the corner posts span the ground to the top', () => {
    const s = gridCageSegments({ half: 100, spacing: 100, height: 100 }, 0);
    const posts = [];
    for (let i = 0; i < s.length; i += 6) if (s[i] === s[i + 3] && s[i + 1] === s[i + 4] && s[i + 2] === 0 && s[i + 5] === 100) posts.push(i);
    expect(posts.length).toBe(4);
  });
});

describe('the grid cage preset', () => {
  it('macheta/cadru-de-grila switches it on and nothing else', async () => {
    const { themeAsShown } = await import('./config');
    const t = themeAsShown('macheta', 'cadru-de-grila');
    expect(gridCageOf(t.fx).enabled).toBe(true);
    expect(gridCageOf(themeAsShown('macheta').fx).enabled).toBe(false);
  });
});
