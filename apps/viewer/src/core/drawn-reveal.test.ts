import { describe, expect, it } from 'vitest';
import { DRAWN, drawnLength, drawnStage, networkTimes, timeScene, yearWash, WASH, type DrawnInput } from './drawn-reveal';

const input = (): DrawnInput => ({
  w: 1920, h: 1080,
  roads: [
    { line: [[960, 540], [1160, 540], [1360, 540]], cls: 'primary' },
    { line: [[1360, 540], [1360, 840]], cls: 'residential' },
    { line: [[100, 100], [200, 100]], cls: 'residential' }, // not joined to the rest
  ],
  buildings: [
    { ring: [[1000, 560], [1040, 560], [1040, 600], [1000, 600]], year: 1780, id: 'a' },
    { ring: [[1700, 900], [1740, 900], [1740, 940], [1700, 940]], year: 1975, id: 'b' },
    { ring: [[300, 300], [340, 300], [340, 340], [300, 340]], year: null, id: 'c' },
  ],
  water: [[[0, 1000], [400, 1000], [400, 1080], [0, 1080]]],
  green: [],
});

describe('drawn reveal', () => {
  it('runs the pen along the network from the point, a part apart starting where it comes closest', () => {
    const t = networkTimes(input().roads.map((r) => r.line), 960, 540);
    expect(t[0][0]).toBe(0);
    expect(t[0][2]).toBeCloseTo(400, 0);
    expect(t[1][1]).toBeCloseTo(700, 0); // 400 along the street, then 300 down the side street
    expect(t[2][0]).toBeGreaterThan(0); // the lifted pen: a jump, never 0
  });

  it('times every point 0..1, the centre first, the far buildings later', () => {
    const s = timeScene(input(), 960, 540, DRAWN);
    for (const l of s.lines) for (const v of l.t) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    for (const l of s.lines) expect(l.t.length).toBe(l.pts.length);
    const outline = (x: number) => s.lines.find((l) => l.pts[0][0] === x)!;
    expect(outline(1000).t[0]).toBeLessThan(outline(1700).t[0]);
  });

  it('by year, the oldest building first and the unknown last', () => {
    const s = timeScene(input(), 960, 540, { ...DRAWN, order: 'year', stagger: 0 });
    const start = (x: number) => s.lines.find((l) => l.pts[0][0] === x)!.t[0];
    expect(start(1000)).toBeLessThan(start(1700));
    expect(start(300)).toBeGreaterThan(start(1700));
  });

  it('washes the buildings by their real year, the unknown in a neutral wash', () => {
    expect(yearWash(null)).toBe(WASH.unknown);
    expect(yearWash(1780)).not.toBe(yearWash(1975));
    const s = timeScene(input(), 960, 540, DRAWN);
    expect(s.washes.filter((w) => w.color === WASH.unknown)).toHaveLength(1);
    expect(s.washes[0].color).toBe(WASH.water);
  });

  it('goes through its stages in order and ends', () => {
    expect(drawnStage(DRAWN, 0)).toBe('wait');
    expect(drawnStage(DRAWN, DRAWN.delay + 0.1)).toBe('ink');
    expect(drawnStage(DRAWN, DRAWN.delay + DRAWN.inkTime + 0.1)).toBe('settle');
    expect(drawnStage(DRAWN, DRAWN.delay + DRAWN.inkTime + DRAWN.settle + 0.1)).toBe('wash');
    expect(drawnStage(DRAWN, drawnLength(DRAWN) + 0.1)).toBe('dry');
  });

  it('inks the mapped trees and washes the canopy model without ink', () => {
    const s = timeScene({ ...input(), trees: [{ p: [900, 500], r: 6, mapped: true, id: 'm' }, { p: [800, 500], r: 6, mapped: false, id: 'c' }] }, 960, 540, DRAWN);
    const near = (x: number) => (l: { pts: [number, number][] }) => l.pts.every(([px]) => Math.abs(px - x) < 12);
    expect(s.lines.filter(near(900)).length).toBeGreaterThanOrEqual(1); // the crown, and its leaf ticks
    expect(s.lines.filter(near(800))).toHaveLength(0);
    expect(s.washes.filter((w) => w.color === WASH.tree)).toHaveLength(1);
    expect(s.washes.filter((w) => w.color === WASH.treeShade)).toHaveLength(1);
    expect(s.washes.filter((w) => w.color === WASH.canopy)).toHaveLength(1);
  });

  it('draws each tree from its own seed: two trees of the same size differ, the same tree is the same', () => {
    const one = (id: string) => timeScene({ ...input(), roads: [], buildings: [], water: [], trees: [{ p: [500, 500], r: 8, mapped: true, id }] }, 960, 540, DRAWN).lines[0].pts;
    expect(one('a')).toEqual(one('a'));
    expect(one('a')).not.toEqual(one('b'));
  });
});
