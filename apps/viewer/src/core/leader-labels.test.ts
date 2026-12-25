// Boxed labels with dotted leaders: the texts from the manifest, the boxes off each other and inside the safe area.
import { describe, expect, it } from 'vitest';
import { LEADER_LABELS, leaderDots, leaderLabelsOf, placeLeaders, type LeaderInput, type Rect } from './leader-labels';
import { fxDefaults } from './fx';
import type { Manifest } from '@orizont3d/data/manifest';

const manifest = { canal: { source: 's', license: 'l', extracted: '2026-11-14', count: 10, stats: { z_in_m: 350, z_out_m: 325, total_km: 7.2 } } } as unknown as Manifest;
const FRAME: Rect = { x: 0, y: 0, w: 1920, h: 1080 }, SAFE: Rect = { x: 77, y: 54, w: 1766, h: 900 };
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (r: Rect, s: Rect) => r.x >= s.x - 1e-6 && r.y >= s.y - 1e-6 && r.x + r.w <= s.x + s.w + 1e-6 && r.y + r.h <= s.y + s.h + 1e-6;

describe('the leader labels', () => {
  it('are off by default, with no label', () => {
    expect(fxDefaults().leaderLabels).toEqual({ enabled: false, labels: [] });
    expect(LEADER_LABELS.enabled).toBe(false);
    expect(leaderLabelsOf(undefined, 'en', manifest)).toEqual([]);
    expect(leaderLabelsOf({ leaderLabels: { enabled: false, labels: [{ at: [23.55, 46.76], text: { en: 'a', ro: 'a' }, dx: 1, dy: 1 }] } }, 'en', manifest)).toEqual([]);
  });
  it('fills the texts from the manifest, in the clip\'s language', () => {
    const fx = { leaderLabels: { enabled: true, labels: [
      { at: [23.5508, 46.7643], text: { en: 'Intake {canal.z_in_m} m', ro: 'Priză {canal.z_in_m} m' }, dx: 6, dy: -10 },
      { at: [23.6139, 46.7915], text: { en: 'Outfall {canal.z_out_m} m', ro: 'Vărsare {canal.z_out_m} m' }, dx: -6, dy: -10 },
    ] } };
    expect(leaderLabelsOf(fx, 'en', manifest)).toEqual([{ at: [23.5508, 46.7643], text: 'Intake 350 m', dx: 6, dy: -10 }, { at: [23.6139, 46.7915], text: 'Outfall 325 m', dx: -6, dy: -10 }]);
    expect(leaderLabelsOf(fx, 'ro', manifest).map((l) => l.text)).toEqual(['Priză 350 m', 'Vărsare 325 m']);
  });
  it('leaves out a label whose figure the manifest does not have, never a dash or the raw placeholder', () => {
    const fx = { leaderLabels: { enabled: true, labels: [
      { at: [23.55, 46.76], text: { en: 'Flow {canal.flow_m3s} m3/s', ro: 'Debit {canal.flow_m3s} m3/s' }, dx: 6, dy: -10 },
      { at: [23.56, 46.76], text: { en: '{canal.total_km} km mapped', ro: '{canal.total_km} km cartați' }, dx: 6, dy: -10 },
      { at: [23.57], text: { en: 'no place', ro: 'fără loc' }, dx: 0, dy: 0 },
      { at: [23.58, 46.76], text: { en: '  ', ro: '' }, dx: 0, dy: 0 },
    ] } };
    expect(leaderLabelsOf(fx, 'en', manifest).map((l) => l.text)).toEqual(['7.2 km mapped']);
    expect(leaderLabelsOf(fx, 'ro', manifest).map((l) => l.text)).toEqual(['7,2 km cartați']);
    // while the manifest loads: none of the labels that need it
    expect(leaderLabelsOf(fx, 'en', null)).toEqual([]);
  });
  it('puts a box at its offset from the point: right of it, left of it, over it', () => {
    const [r, l, c] = placeLeaders([
      { anchor: [400, 300], w: 200, h: 40, dx: 60, dy: -100 },
      { anchor: [1000, 500], w: 200, h: 40, dx: -60, dy: 0 },
      { anchor: [1500, 700], w: 200, h: 40, dx: 0, dy: -120 },
    ], FRAME, SAFE, 8);
    expect(r.box).toEqual({ x: 460, y: 180, w: 200, h: 40 });
    expect(l.box).toEqual({ x: 740, y: 480, w: 200, h: 40 });
    expect(c.box).toEqual({ x: 1400, y: 560, w: 200, h: 40 });
    // the leader leaves the box at its nearest point to the anchor
    expect(r.from).toEqual([460, 220]);
    expect(l.from).toEqual([940, 500]);
    expect(c.from).toEqual([1500, 600]);
  });
  it('clamps a box inside the safe area, the leader following', () => {
    const [p] = placeLeaders([{ anchor: [1900, 20], w: 300, h: 40, dx: 80, dy: -80 }], FRAME, SAFE, 8);
    expect(inside(p.box, SAFE)).toBe(true);
    expect(p.box.x + p.box.w).toBeCloseTo(SAFE.x + SAFE.w, 6);
    expect(p.anchor).toEqual([1900, 20]);
  });
  it('leaves out a label whose point the map does not show, or whose box cannot fit', () => {
    const items: LeaderInput[] = [
      { anchor: null, w: 100, h: 40, dx: 10, dy: 10 },
      { anchor: [-5, 300], w: 100, h: 40, dx: 10, dy: 10 },
      { anchor: [300, 1200], w: 100, h: 40, dx: 10, dy: 10 },
      { anchor: [300, 300], w: 5000, h: 40, dx: 10, dy: 10 },
      { anchor: [600, 300], w: 100, h: 40, dx: 10, dy: 10 },
    ];
    expect(placeLeaders(items, FRAME, SAFE, 8).map((p) => p.i)).toEqual([4]);
  });
  it('never lets two boxes overlap, nor a box sit on a point, and keeps them all in the safe area', () => {
    // the same seeded scatter every run: crowded points, mixed offsets, some at the frame's edges
    let seed = 15;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let run = 0; run < 40; run++) {
      const n = 3 + Math.floor(rnd() * 12);
      const items: LeaderInput[] = Array.from({ length: n }, () => ({ anchor: [rnd() * 1920, rnd() * 1080] as [number, number], w: 120 + rnd() * 260, h: 36, dx: (rnd() - 0.5) * 240, dy: (rnd() - 0.5) * 240 }));
      // a cluster: the worst case, many labels wanting the same place
      for (let k = 0; k < 4; k++) items.push({ anchor: [900 + k * 6, 500 + k * 4], w: 220, h: 36, dx: 40, dy: -60 });
      const placed = placeLeaders(items, FRAME, SAFE, 8);
      expect(placed.length).toBeGreaterThan(0);
      for (const p of placed) {
        expect(inside(p.box, SAFE)).toBe(true);
        for (const q of placed) {
          if (q !== p) expect(hit(p.box, q.box)).toBe(false);
          expect(q.anchor[0] > p.box.x && q.anchor[0] < p.box.x + p.box.w && q.anchor[1] > p.box.y && q.anchor[1] < p.box.y + p.box.h).toBe(false);
        }
      }
    }
  });
  it('moves the second of two labels that want the same place, and both stay', () => {
    const placed = placeLeaders([{ anchor: [900, 500], w: 220, h: 36, dx: 40, dy: -60 }, { anchor: [904, 503], w: 220, h: 36, dx: 40, dy: -60 }], FRAME, SAFE, 8);
    expect(placed).toHaveLength(2);
    expect(hit(placed[0].box, placed[1].box)).toBe(false);
    expect(Math.abs(placed[0].box.y - placed[1].box.y)).toBeGreaterThanOrEqual(36 + 8 - 1e-9);
  });
  it('is the same layout whatever the order the labels are listed in', () => {
    const a: LeaderInput = { anchor: [900, 500], w: 220, h: 36, dx: 40, dy: -60 }, b: LeaderInput = { anchor: [904, 520], w: 180, h: 36, dx: 40, dy: -60 };
    const one = placeLeaders([a, b], FRAME, SAFE, 8), two = placeLeaders([b, a], FRAME, SAFE, 8);
    expect(one.find((p) => p.i === 0)!.box).toEqual(two.find((p) => p.i === 1)!.box);
    expect(one.find((p) => p.i === 1)!.box).toEqual(two.find((p) => p.i === 0)!.box);
  });
  it('dots the leader evenly, a dot on the box and a dot on the point', () => {
    const d = leaderDots(100, 12)!;
    expect(d.dash[0]).toBe(0);
    expect(d.dash[1]).toBeCloseTo(100 / 8, 9);
    expect(d.count).toBe(9);
    expect((d.count - 1) * d.dash[1]).toBeCloseTo(100, 9);
    expect(leaderDots(5, 12)).toBeNull();
    expect(leaderDots(0, 12)).toBeNull();
  });
});
