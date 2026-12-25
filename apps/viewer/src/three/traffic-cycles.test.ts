// The light cycles' numbers (three/traffic-cycles.ts): the trail is the way driven, its length the speed; the street
// under a vehicle; a node's vehicles as the pipeline counts them.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { type EdgeFlowFile } from './traffic-edges';
import { decodeTracks, type TrackSet } from './traffic-tracks';
import { CYCLE_MIN_METRES, CYCLE_POINTS, CYCLE_SEGMENTS, CYCLE_VERTS, cycleRibbon, cycleStatics, cycleTrail, edgeGrid, edgeOfTrail, edgeUnder, nodeVehicles } from './traffic-cycles';

const track = (t: number[], x: number[], y: number[]) => ({ t: Float64Array.from(t), x: Float64Array.from(x), y: Float64Array.from(y) });
// 100 s east at 10 m/s, 100 s standing, then 100 s north at 2 m/s
const tr = track([0, 100, 200, 300], [0, 1000, 1000, 1000], [0, 0, 0, 200]);

describe('a cycle\'s trail', () => {
  it('is the way driven in the last seconds, head first: its length is the speed', () => {
    const out = new Float32Array(CYCLE_POINTS * 2);
    expect(cycleTrail(tr, 50, 20, 0, out)).toBeCloseTo(200, 3);           // 10 m/s for 20 s
    expect(out[0]).toBeCloseTo(500, 3); expect(out[CYCLE_SEGMENTS * 2]).toBeCloseTo(300, 3);
    expect(cycleTrail(tr, 280, 20, Math.PI / 2, out)).toBeCloseTo(40, 3);  // 2 m/s
    expect(out[1]).toBeCloseTo(160, 3); expect(out[CYCLE_SEGMENTS * 2 + 1]).toBeCloseTo(120, 3);
  });
  it('a standing vehicle is a short mark behind it, along its heading', () => {
    const out = new Float32Array(CYCLE_POINTS * 2);
    expect(cycleTrail(tr, 190, 20, 0, out)).toBe(CYCLE_MIN_METRES);
    expect(out[0]).toBeCloseTo(1000, 3); expect(out[CYCLE_SEGMENTS * 2]).toBeCloseTo(1000 - CYCLE_MIN_METRES, 3); expect(out[CYCLE_SEGMENTS * 2 + 1]).toBeCloseTo(0, 5);
  });
  it('the slower the vehicle, the shorter the trail, down to the mark', () => {
    const out = new Float32Array(CYCLE_POINTS * 2);
    const fast = cycleTrail(tr, 60, 20, 0, out), slow = cycleTrail(tr, 260, 20, Math.PI / 2, out), still = cycleTrail(tr, 150, 20, 0, out);
    expect(fast).toBeGreaterThan(slow); expect(slow).toBeGreaterThan(still);
  });
  it('holds at the track\'s start (no trail before the vehicle entered) and is the same for the same second', () => {
    const a = new Float32Array(CYCLE_POINTS * 2), b = new Float32Array(CYCLE_POINTS * 2);
    expect(cycleTrail(tr, 5, 20, 0, a)).toBeCloseTo(50, 3);
    cycleTrail(tr, 250, 20, 0, b); cycleTrail(tr, 5, 20, 0, b);
    expect(Array.from(b)).toEqual(Array.from(a));
  });
  it('becomes a ribbon: two vertices a point, the normal across the way driven', () => {
    const pts = new Float32Array(CYCLE_POINTS * 3);
    for (let i = 0; i < CYCLE_POINTS; i++) { pts[i * 3] = 100 - i * 10; pts[i * 3 + 2] = 7; }   // driving east
    const pos = new Float32Array(CYCLE_VERTS * 3 * 2), nor = new Float32Array(CYCLE_VERTS * 2 * 2);
    cycleRibbon(pts, 0, pos, nor, CYCLE_VERTS);
    for (let v = CYCLE_VERTS; v < CYCLE_VERTS * 2; v++) { expect(nor[v * 2]).toBeCloseTo(0, 6); expect(nor[v * 2 + 1]).toBeCloseTo(1, 6); expect(pos[v * 3 + 2]).toBe(7); }
    expect(pos[CYCLE_VERTS * 3]).toBe(100); expect(pos[(CYCLE_VERTS * 2 - 1) * 3]).toBe(100 - CYCLE_SEGMENTS * 10);
    const st = cycleStatics(2);
    expect(Array.from(st.across.subarray(0, 4))).toEqual([-1, 1, -1, 1]);
    expect(st.along[0]).toBe(0); expect(st.along[CYCLE_VERTS - 1]).toBe(1);
    expect(st.index.length).toBe(2 * CYCLE_SEGMENTS * 6); expect(Math.max(...st.index)).toBe(2 * CYCLE_VERTS - 1);
  });
});

const set: Pick<TrackSet, 'lon0' | 'lat0'> = { lon0: 23.5, lat0: 46.76 };
const kx = 111_320 * Math.cos((46.76 * Math.PI) / 180);
const series = { osm: 1, name: '', lanes: 1, length: 500, free_kmh: 50, flow: [600], dens: [10], speed: [25] };
const flow: EdgeFlowFile = { t0: 0, step: 60, n: 1, edges: [
  { ...series, id: '7#0', coords: [[23.5, 46.76], [23.5 + 500 / kx, 46.76]] },           // east
  { ...series, id: '-7#0', coords: [[23.5 + 500 / kx, 46.76], [23.5, 46.76]] },          // the same street, west
] };

describe('the street under a vehicle', () => {
  const g = edgeGrid(flow, set);
  it('is the edge that runs its way: the other direction of the street is another edge', () => {
    expect(edgeUnder(g, 250, 1, 1, 0)).toBe(0);
    expect(edgeUnder(g, 250, 1, -1, 0)).toBe(1);
    expect(edgeUnder(g, 250, 40, 1, 0)).toBe(-1);
  });
  it('while the head is off the net, the street under the trail behind it', () => {
    const pts = new Float32Array(CYCLE_POINTS * 2);
    for (let i = 0; i < CYCLE_POINTS; i++) { pts[i * 2] = 530 - i * 10; pts[i * 2 + 1] = 0; }   // the head 30 m past the edge's end
    expect(edgeUnder(g, 530, 0, 1, 0)).toBe(-1);
    expect(edgeOfTrail(g, pts, 0, 0)).toBe(0);
  });
});

describe('a node\'s vehicles', () => {
  const tracks: TrackSet = { lon0: 23.5, lat0: 46.76, q: 0.2, tracks: [track([0, 10, 20], [0, 100, 200], [0, 0, 0]), track([0, 10, 20], [0, 100, 200], [60, 60, 60]), track([0, 10], [90, 95], [20, 20])] };
  it('are the tracks with a point within the radius of the node (the pipeline\'s rule)', () => {
    const at: [number, number] = [23.5 + 100 / kx, 46.76];
    expect(Array.from(nodeVehicles(tracks, { id: 'n', at }, 25))).toEqual([1, 0, 1]);
    expect(nodeVehicles(tracks, { id: 'n', at }, 25)).toBe(nodeVehicles(tracks, { id: 'n', at }, 25));
  });
  const dir = new URL('../../../../data/cluj-napoca/traffic/', import.meta.url);
  it.skipIf(!existsSync(new URL('nodes-pm.json', dir)))('count as traffic/nodes-pm.json says, node by node', () => {
    const nodes = JSON.parse(readFileSync(new URL('nodes-pm.json', dir), 'utf8')) as { radius_m: number; nodes: { id: string; at: [number, number]; vehicles: number }[] };
    const gz = gunzipSync(readFileSync(new URL('traffic-tracks-pm.bin.gz', dir)));
    const real = decodeTracks(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength) as ArrayBuffer);
    for (const n of nodes.nodes) expect([n.id, nodeVehicles(real, n, nodes.radius_m).reduce((s, v) => s + v, 0)]).toEqual([n.id, n.vehicles]);
  });
});
