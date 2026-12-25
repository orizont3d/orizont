// The load of the nearest simulated street (three/traffic-load-field.ts), for the layers that echo the bundles.
import { describe, expect, it } from 'vitest';
import { type EdgeFlowFile } from './traffic-edges';
import { prepareEdgeLooks } from './traffic-ribbons';
import { TRAFFIC } from '../core/traffic-source';
import { edgeAtLngLat, edgeTwins, LOAD_GLSL, LOAD_REACH, LOAD_WEIGHT, loadClass, loadClassesAt, rasterEdges } from './traffic-load-field';

const kx = 111_320 * Math.cos((46.76 * Math.PI) / 180), KY = 111_320;
const mk = (id: string, coords: [number, number][], speed: number[], flow = [600, 600]) => ({ id, osm: 1, name: '', lanes: 1, length: 500, free_kmh: 50, coords, flow, dens: [10, 10], speed });
const file: EdgeFlowFile = { t0: 57600, step: 60, n: 2, edges: [
  mk('7#0', [[23.5, 46.76], [23.5 + 500 / kx, 46.76]], [50, 50]),                        // free both minutes
  mk('-7#0', [[23.5 + 500 / kx, 46.76], [23.5, 46.76]], [50, 10]),                       // its other direction: jams
  mk('9#0', [[23.5, 46.76 + 400 / KY], [23.5 + 500 / kx, 46.76 + 400 / KY]], [0, 0], [0, 0]),   // nobody drove
] };

describe('the edge map', () => {
  const r = rasterEdges(file, 256);
  it('gives a point the nearest simulated edge within the reach, and nothing beyond it', () => {
    expect([0, 1]).toContain(edgeAtLngLat(r, 23.5 + 250 / kx, 46.76 + 10 / KY));
    expect(edgeAtLngLat(r, 23.5 + 250 / kx, 46.76 + 395 / KY)).toBe(2);
    expect(edgeAtLngLat(r, 23.5 + 250 / kx, 46.76 + 200 / KY)).toBe(-1);            // between the two streets, 200 m from both
    expect(edgeAtLngLat(r, 23.5 + 250 / kx, 46.76 - (LOAD_REACH + 15) / KY)).toBe(-1);
    expect(edgeAtLngLat(r, 30, 50)).toBe(-1);
  });
  it('keeps an empty border, so a point outside the box reads none', () => {
    for (let c = 0; c < r.size; c++) for (const row of [0, r.size - 1]) expect(r.data[(row * r.size + c) * 2] + r.data[(row * r.size + c) * 2 + 1]).toBe(0);
  });
});

describe('the load classes', () => {
  const steps = TRAFFIC.loadSteps;
  it('are the ribbons\' steps: 0 nobody drove, 1 flows .. 4 jammed', () => {
    expect([0, 1, 1.24, 1.25, 1.5, 1.99, 2, 9].map((l) => loadClass(l, steps))).toEqual([0, 1, 1, 2, 3, 3, 4, 4]);
    expect(LOAD_WEIGHT[3]).toBe(1); expect([...LOAD_WEIGHT].sort((a, b) => a - b)).toEqual(LOAD_WEIGHT);   // the jam's red the strongest
  });
  it('a street takes the worse of its two directions, minute by minute; nothing outside the window', () => {
    const L = prepareEdgeLooks(file, 2400), twins = edgeTwins(file), out = new Uint8Array(3);
    expect(Array.from(twins)).toEqual([1, 0, -1]);
    expect(loadClassesAt(L, 57600 + 90, steps, twins, out)).toBe(1);
    expect(out[0]).toBe(out[1]); expect(out[0]).toBe(loadClass(L.load[1 * L.n + 1], steps)); expect(out[0]).toBeGreaterThan(1);
    expect(out[2]).toBe(0);
    const kept = Array.from(out);
    expect(loadClassesAt(L, 57600 - 1, steps, twins, out)).toBe(-1);
    expect(Array.from(out)).toEqual(kept);
  });
  it('the shader reads the same two textures and the same weights', () => {
    for (const w of LOAD_WEIGHT) expect(LOAD_GLSL).toContain(w.toFixed(2));
    expect(LOAD_GLSL).toContain('step(0.5, idx) * uLoadOn');
  });
});
