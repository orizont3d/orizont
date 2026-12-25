// Off by default and set by no story, deterministic on the export clock, a flock (it keeps together, in its band),
// drawn to the GBIF places, shy of the predator, honest in its note.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { anchorAt, createFlock, crowAnchors, crowRecords, CROWS, crowsLook, crowsNote, flockAt, mulberry32, nearAnchors, stepFlock, type Anchor } from './crows';
import { setCrows } from '../map/crows';

const root = new URL('../../../../', import.meta.url);
const stories = readdirSync(new URL('stories/', root)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(`stories/${f}`, root), 'utf8')) as { id: string; steps: { fx?: Record<string, unknown> }[] });
const small = { ...CROWS, count: 60 };
const centroid = (f: { n: number; pos: Float32Array }) => { let x = 0, y = 0; for (let i = 0; i < f.n; i++) { x += f.pos[i * 3]; y += f.pos[i * 3 + 1]; } return [x / f.n, y / f.n]; };

describe('the crows (fx.crows)', () => {
  it('is off by default; no story step switches it on', () => {
    expect(CROWS.enabled).toBe(false);
    expect(crowsLook({})).toEqual(CROWS);
    for (const s of stories) for (const st of s.steps) { expect((st.fx?.crows as { enabled?: boolean } | undefined)?.enabled, s.id).toBeUndefined(); expect(crowsLook({ fx: st.fx }).enabled).toBe(false); }
  });

  it('adds nothing to a map while it is off', async () => {
    const m = { getLayer: vi.fn(() => undefined), addLayer: vi.fn(), removeLayer: vi.fn(), getStyle: vi.fn(() => ({})) };
    await setCrows(m as never, { id: 'cluj-napoca', center: [23.59, 46.77], sources: {} } as never, {});
    expect(m.addLayer).not.toHaveBeenCalled();
  });

  it('the seeded generator repeats itself', () => {
    const a = mulberry32(16), b = mulberry32(16);
    for (let i = 0; i < 5; i++) expect(a()).toBe(b());
    expect(mulberry32(17)()).not.toBe(mulberry32(16)());
  });

  it('is a function of the time: from the seed or step by step, the same flock', () => {
    const anchors: Anchor[] = [{ x: 300, y: 0, w: 10 }];
    const once = flockAt(small, anchors, 4);
    const half = flockAt(small, anchors, 2);
    const twice = flockAt(small, anchors, 4, half);
    expect(Array.from(twice.pos)).toEqual(Array.from(once.pos));
    // A jump back starts again from the seed, and lands on the same flock.
    expect(Array.from(flockAt(small, anchors, 2, once).pos)).toEqual(Array.from(half.pos));
  });

  it('flies as a flock in its band and goes to the anchor', () => {
    const anchors: Anchor[] = [{ x: 400, y: 200, w: 5 }];
    let f = createFlock(small, anchors);
    for (let k = 0; k < 30 * 40; k++) f = stepFlock(f, small, anchors);
    const [cx, cy] = centroid(f);
    expect(Math.hypot(cx - 400, cy - 200)).toBeLessThan(small.radius);
    for (let i = 0; i < f.n; i++) {
      expect(f.pos[i * 3 + 2]).toBeGreaterThan(small.minHeight - 30);
      expect(f.pos[i * 3 + 2]).toBeLessThan(small.maxHeight + 30);
      expect(Math.hypot(f.vel[i * 3], f.vel[i * 3 + 1], f.vel[i * 3 + 2])).toBeLessThanOrEqual(small.maxSpeed + 1e-3);
    }
  });

  it('keeps away from the predator', () => {
    const anchors: Anchor[] = [];
    let a = createFlock(small, anchors), b = a;
    const [cx, cy] = centroid(a);
    for (let k = 0; k < 60; k++) { a = stepFlock(a, small, anchors, [cx, cy]); b = stepFlock(b, small, anchors, null); }
    const spread = (f: typeof a) => { let s = 0; for (let i = 0; i < f.n; i++) s += Math.hypot(f.pos[i * 3] - cx, f.pos[i * 3 + 1] - cy); return s / f.n; };
    expect(spread(a)).toBeGreaterThan(spread(b));
  });

  it('reads the rook and jackdaw records from the hexes (GBIF names, old and new jackdaw genus)', () => {
    expect(crowRecords('Corvus frugilegus (19); Culex pipiens (13); Coloeus monedula (11); Columba livia (10); Corvus cornix (5)')).toBe(30);
    expect(crowRecords('Corvus monedula (4)')).toBe(4);
    expect(crowRecords('Corvus cornix (40); Corvus corax (2)')).toBe(0);
    expect(crowRecords(null)).toBe(0);
    const hex = (lng: number, top: string) => ({ geometry: { type: 'Polygon', coordinates: [[[lng, 0], [lng + 2, 0], [lng + 2, 2], [lng, 2], [lng, 0]]] }, properties: { top } });
    const a = crowAnchors([hex(0, 'Corvus frugilegus (3)'), hex(10, 'Corvus cornix (9)'), hex(20, 'Coloeus monedula (8)')], (x, y) => [x, y]);
    expect(a).toEqual([{ x: 21, y: 1, w: 8 }, { x: 1, y: 1, w: 3 }]);
    expect(nearAnchors(a, 5)).toEqual([{ x: 1, y: 1, w: 3 }]);
    expect(anchorAt(a, 0, 25)).toEqual([21, 1]);
    expect(anchorAt(a, 26, 25)).toEqual([1, 1]);
    expect(anchorAt([], 26, 25)).toEqual([0, 0]);
  });

  it('the real hexes of Cluj-Napoca have rook / jackdaw records near the centre (if the data is here)', () => {
    let fc: { features: never[] };
    try { fc = JSON.parse(readFileSync(new URL('data/cluj-napoca/species-hex-a.geojson', root), 'utf8')); } catch { return; }
    const k = Math.cos((46.77 * Math.PI) / 180) * 111320;
    const a = nearAnchors(crowAnchors(fc.features, (lng, lat) => [(lng - 23.5899) * k, (lat - 46.7697) * 111320]), CROWS.reach);
    expect(a.length).toBeGreaterThan(0);
  });

  it('says it is illustrative, or decorative with no records', () => {
    expect(crowsNote('en', [])).toMatch(/decorative/);
    expect(crowsNote('en', [{ x: 0, y: 0, w: 30 }, { x: 1, y: 1, w: 4 }])).toMatch(/not a count.*2 hexes with 34 GBIF/);
    expect(crowsNote('ro', [{ x: 0, y: 0, w: 3 }])).not.toMatch(/[\u2013\u2014]/);
  });
});

import { birdTriangles } from '../three/crows-layer';
describe('the bird\'s silhouette', () => {
  it('is whole triangles, with the wing weight rising to the tips and none on the body', () => {
    const { v, wing } = birdTriangles();
    expect(v.length % 9).toBe(0);
    expect(wing.length).toBe(v.length / 3);
    expect(Math.max(...wing)).toBe(1);
    expect(Math.min(...wing)).toBe(0);
    const xs = v.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeCloseTo(0.5);
    expect(Math.min(...xs)).toBeCloseTo(-0.5);
  });
});
