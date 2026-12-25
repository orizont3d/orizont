import { describe, expect, it } from 'vitest';
import { LOAD_UNKNOWN, corridorOf, corridorRuns, loadColor, mareyWords, nodeMarey, readoutLines, roThousands, runTimeAt, worstWindow, type EdgeLine } from './node-hud';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { storyFx } from './story-fx';
import { nodeClickAt } from '../map/node-click';
import type { StoryStep } from './stories';

const manifest = { 'traffic-nodes': { source: '', license: '', extracted: '', count: 8, stats: { n1_vehicles: 2078, n1_conflicts: 453, n4_vehicles: 647, n4_conflicts: null } } } as unknown as Manifest;

describe('the readout pill', () => {
  it('fills its figures from the keys, groups the thousands with a space in Romanian, leaves out a missing near-miss count (E26)', () => {
    expect(readoutLines({ name: 'Moților x Coșbuc', place: 'Cluj-Napoca', key: 'n1' }, 'en', (t) => fillNumbers(t, manifest, 'en'))).toEqual(['MOȚILOR X COȘBUC · CLUJ-NAPOCA', 'CARS 2,078 · NEAR-MISSES 453']);
    expect(readoutLines({ name: 'Moților x Coșbuc', place: 'Cluj-Napoca', key: 'n1' }, 'ro', (t) => fillNumbers(t, manifest, 'ro'))[1]).toMatch(/^MAȘINI 2\s078 · APROAPE-ACCIDENTE 453$/u);
    expect(readoutLines({ name: { en: 'Roundabout by the bridge', ro: 'Giratoriul de lângă pod' }, place: 'Cluj-Napoca', key: 'n4' }, 'en', (t) => fillNumbers(t, manifest, 'en'))).toEqual(['ROUNDABOUT BY THE BRIDGE · CLUJ-NAPOCA', 'CARS 647']);
  });
  it('groups only whole thousands, never a decimal', () => {
    expect(roThousands('1.033 și 2,13 și 12.345.678')).toBe('1 033 și 2,13 și 12 345 678');
  });
});

describe('the load ramp', () => {
  it('has the key\'s colors and thresholds, gray when unknown', () => {
    expect([1, 1.3, 1.7, 2, 5].map(loadColor)).toEqual(['#2ee6ff', '#7a6cff', '#ff4fd8', '#ff3b1f', '#ff3b1f']);
    expect(loadColor(null)).toBe(LOAD_UNKNOWN);
  });
});

// A straight street westward along y = 0 in three edges, its twin the other way, and a side street.
const lon0 = 23.5, lat0 = 46.75, mPerLng = 111_320 * Math.cos((lat0 * Math.PI) / 180);
const ll = (x: number, y = 0): [number, number] => [lon0 + x / mPerLng, lat0 + y / 111_320];
const edges: EdgeLine[] = [
  { id: 'a', name: 'Main', coords: [ll(1000), ll(500)] },
  { id: 'b', name: 'Main', coords: [ll(490), ll(100)] },
  { id: 'c', name: 'Main', coords: [ll(90), ll(-300)] },
  { id: '-b', name: 'Main', coords: [ll(100, 3), ll(490, 3)] },
  { id: 'side', name: 'Side', coords: [ll(500, 400), ll(500, 10)] },
];
const node = ll(100);

describe('the Marey of the node', () => {
  const c = corridorOf(edges, 'b', node, lon0, lat0)!;
  it('chains the street through the node, the same way only', () => {
    expect(c.pts[0].x).toBeCloseTo(1000, 0);
    expect(c.pts[c.pts.length - 1].x).toBeCloseTo(-300, 0);
    expect(c.nodeAt).toBeCloseTo(900, 0);
  });
  // car 0 drives at 50 km/h (13.9 m/s); car 1 stands 60 s at x = 200; car 2 goes the other way; car 3 crosses
  const drive = (x0: number, x1: number, t0: number, v: number, stop?: { at: number; s: number }) => {
    const t: number[] = [], x: number[] = [], y: number[] = [];
    let tt = t0;
    for (let xx = x0; xx >= x1; xx -= 10) { t.push(tt); x.push(xx); y.push(0); tt += 10 / v; if (stop && Math.abs(xx - stop.at) < 5) tt += stop.s; }
    return { t, x, y };
  };
  const tracks = [drive(990, -290, 0, 13.9), drive(990, -290, 30, 13.9, { at: 200, s: 60 }),
    { t: [0, 10, 20], x: [0, 140, 280], y: [3, 3, 3] }, { t: [0, 10, 20], x: [500, 500, 500], y: [300, 0, -300] }];
  const runs = corridorRuns(tracks, c);
  it('keeps the cars driving along it downstream', () => {
    expect(runs.map((r) => r.id)).toEqual(['0', '1']);
    expect(runTimeAt(runs[0], 900)!).toBeCloseTo((900 - 10) / 13.9, 1);
  });
  it('picks the slowest window by the data and colors each leg by the key', () => {
    const w = worstWindow(runs, c.nodeAt, 0, 600)!;
    expect(w.t0).toBe(0);
    const m = nodeMarey(runs, c.nodeAt, w, 50)!;
    expect(m.cars).toBe(2);
    expect(new Set(m.legColors[0])).toEqual(new Set(['#2ee6ff']));
    expect(m.legColors[1]).toContain('#ff3b1f');
    expect(m.nodeY).toBeCloseTo(600 / 740, 2); // the stations every 20 m: the last one 140 m past the node
    expect([m.before, m.after]).toEqual([600, 140]);
    expect(nodeMarey(runs, c.nodeAt, w, null)!.legColors[0][0]).toBe(LOAD_UNKNOWN);
    const en = mareyWords(m, 'Main', 'Side', 'en');
    expect(en.dek).toContain('not measured');
    expect(mareyWords(m, 'Main', 'Side', 'ro').dek).toContain('nu măsurătoare');
  });
});

describe('the clicks as a control screen', () => {
  it('locks the reticle, spreads one pulse from the node, shows the pill from the press on', () => {
    const a = nodeClickAt(0), b = nodeClickAt(0.25 + 0.3), rest = nodeClickAt(1.8);
    expect(a.reticle).toBeCloseTo(1.35); expect(a.reticleAlpha).toBe(0); expect(a.pill).toBe(0);
    expect(b.reticle).toBe(1); expect(b.ring).toBeGreaterThan(11); expect(b.ringAlpha).toBeGreaterThan(0); expect(b.pill).toBe(1);
    expect(rest.ringAlpha).toBe(0); expect(rest.reticleAlpha).toBe(1);
  });
  it('puts the reticle, the pill (away from the frame edge) and the stacked signs on the step', () => {
    const step = { cam: [23.533, 46.756, 12.75, 0, 40], duration: 1.8, text: { en: '', ro: '' }, fx: { trafficNodes: {
      at: [[23.550624, 46.7657]], active: 0, click: true, landmark: { at: [23.549798, 46.765692], name: 'MOL' }, signs: [{ at: [23.549342, 46.766373], name: 'Profi' }],
      readout: { name: 'Roundabout', place: 'Cluj-Napoca', key: 'n4' } } } } as unknown as StoryStep;
    const fc = storyFx(step, 'en', (t) => fillNumbers(t, manifest, 'en'));
    const kinds = fc.features.map((f) => f.properties!.kind);
    expect(kinds).toEqual(['tnode', 'tclick', 'treticle', 'tpill', 'tland', 'tland']);
    const pill = fc.features[3].properties!;
    expect(pill.side).toBe('left');
    expect(pill.l2).toBe('CARS 647');
    expect(fc.features.slice(4).map((f) => [f.properties!.label, f.properties!.row])).toEqual([['MOL', 0], ['Profi', 1]]);
  });
});
