// The scenario's layer without a GPU: what it would hand to the renderer for a moment (the instance matrices, the
// colours, the counts, the ribbons' attribute), from a made-up scenario and a map that only answers what the layer asks.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TRAFFIC } from '../core/traffic-source';
import { type EdgeFlowFile } from './traffic-edges';
import { LOOK_STRIDE } from './traffic-ribbons';
import { indexTracks, sampleTracks, SAMPLE_STRIDE, trackFrame } from './traffic-sample';
import { TrafficSumoLayer, type TrafficScenario } from './traffic-sumo-layer';
import { type TrackSet } from './traffic-tracks';

const track = (t: number[], x: number[], y: number[]) => ({ t: Float64Array.from(t), x: Float64Array.from(x), y: Float64Array.from(y) });
const tracks: TrackSet = { lon0: 23.5, lat0: 46.76, q: 0.2, tracks: Array.from({ length: 40 }, (_, i) => track([57600 + i * 10, 57700 + i * 10, 57900 + i * 10], [i * 30, i * 30 + 300, i * 30 + 300], [0, 0, 900])) };
const flow: EdgeFlowFile = { t0: 57600, step: 60, n: 10, edges: [
  { id: 'a', osm: 1, name: 'A', lanes: 2, length: 780, free_kmh: 50, coords: [[23.5, 46.76], [23.51, 46.76]], flow: Array(10).fill(1200), dens: Array(10).fill(40), speed: Array(10).fill(30) },
  { id: 'b', osm: 2, name: 'B', lanes: 1, length: 780, free_kmh: 50, coords: [[23.51, 46.76], [23.51, 46.767]], flow: Array(10).fill(0), dens: Array(10).fill(0), speed: Array(10).fill(0) },
] };
const scenario: TrafficScenario = { source: 'sumo-pm', tracks, flow };
const fakeMap = (zoom: number) => ({ getTerrain: () => null, getLayer: () => undefined, getZoom: () => zoom, triggerRepaint: () => {}, queryTerrainElevation: () => 0, getCenter: () => ({ lng: 23.5, lat: 46.76 }) });

/** A layer with its data and a map, built as onAdd would, without the renderer. */
function layerOn(zoom: number, look = TRAFFIC) {
  const layer = new TrafficSumoLayer({ ...look });
  const inner = layer as unknown as { map: unknown; build(): void; placeCars(tau: number, zoom: number): number; cars: THREE.InstancedMesh; shadows: THREE.InstancedMesh; lights: THREE.InstancedMesh; ribbons: THREE.Mesh };
  inner.map = fakeMap(zoom);
  layer.setData(scenario);
  return { layer, inner };
}

describe('the scenario layer, the frame it prepares', () => {
  it('puts each vehicle where its track says, turned to its heading, the model middle behind the front bumper', () => {
    const { inner } = layerOn(17);
    const tau = 57650, n = inner.placeCars(tau, 17);
    const ix = indexTracks(tracks), out = new Float32Array(40 * SAMPLE_STRIDE), ids = new Int32Array(40);
    expect(n).toBe(sampleTracks(ix, tau, out, ids, 1, 1500, 2.2));
    expect(n).toBe(6);                                           // the vehicles that have left by 16:00:50
    const to = trackFrame(tracks, { lng: 23.5, lat: 46.76 }), xy = [0, 0], m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      inner.cars.getMatrixAt(i, m); m.decompose(p, q, s);
      to(out[i * 3], out[i * 3 + 1], xy);
      expect(p.x).toBeCloseTo(xy[0], 2); expect(p.y).toBeCloseTo(xy[1], 2); expect(p.z).toBe(0);
      expect(s.x).toBeCloseTo(1, 5);
      // heading east: the nose (+x of the model) points east
      expect(new THREE.Vector3(1, 0, 0).applyQuaternion(q).x).toBeCloseTo(Math.cos(out[i * 3 + 2]), 5);
    }
    expect(inner.cars.count).toBe(n); expect(inner.shadows.count).toBe(n); expect(inner.lights.count).toBe(n);
    expect(inner.shadows.instanceMatrix).toBe(inner.cars.instanceMatrix);
    expect(inner.lights.instanceMatrix).toBe(inner.cars.instanceMatrix);
  });
  it('the same moment gives the same buffers, whatever moment was drawn before', () => {
    const a = layerOn(17).inner, b = layerOn(17).inner;
    const n = a.placeCars(57777, 17);
    const want = Array.from((a.cars.instanceMatrix.array as Float32Array).subarray(0, n * 16)), colours = Array.from((a.cars.instanceColor!.array as Float32Array).subarray(0, n * 3));
    b.placeCars(57990, 17); b.placeCars(57605, 17);
    expect(b.placeCars(57777, 17)).toBe(n);
    expect(Array.from((b.cars.instanceMatrix.array as Float32Array).subarray(0, n * 16))).toEqual(want);
    expect(Array.from((b.cars.instanceColor!.array as Float32Array).subarray(0, n * 3))).toEqual(colours);
  });
  it('below the body zoom a vehicle is only its point of light; below the dot zoom, nothing', () => {
    const { inner } = layerOn(14);
    expect(inner.placeCars(57800, 14)).toBeGreaterThan(0);
    expect(inner.cars.count).toBe(0); expect(inner.shadows.count).toBe(0);
    expect(inner.lights.count).toBeGreaterThan(0);
    expect(inner.placeCars(57800, 11)).toBe(0);
    expect(inner.lights.count).toBe(0);
  });
  it('never more instances than the look allows, and none with the vehicles switched off', () => {
    const capped = layerOn(17, { ...TRAFFIC, max: 5 }).inner;
    expect(capped.placeCars(58000, 17)).toBeLessThanOrEqual(5);
    expect(capped.cars.instanceMatrix.count).toBe(5);
    const off = layerOn(17, { ...TRAFFIC, cars: false }).inner;
    expect(off.placeCars(58000, 17)).toBe(0);
  });
  it('builds one ribbon mesh for the edges, with a look per vertex', () => {
    const { inner, layer } = layerOn(13);
    const g = inner.ribbons.geometry;
    expect(g.getAttribute('position').count).toBe(8);
    expect(g.getAttribute('aLook').count).toBe(8);
    expect(g.getAttribute('aLook').itemSize).toBe(LOOK_STRIDE);
    expect(g.index!.count).toBe(12);
    expect(layer.stats()).toMatchObject({ vehicles: 40, ribbonTriangles: 4, carTriangles: 24 });
    expect(layer.scenario).toBe(scenario);
  });
  it('without data it holds nothing', () => {
    const { layer, inner } = layerOn(17);
    layer.setData(null);
    expect(inner.cars).toBeUndefined(); expect(inner.ribbons).toBeUndefined();
  });
});

// The light cycles and the scan ring's mask, as the layer hands them to the renderer.
describe('the scenario layer, the light cycles', () => {
  const cyc = (l: TrafficSumoLayer) => l as unknown as { placeCycles(tau: number): number; placeBoot(tau: number, still: boolean): void; cycles: THREE.Mesh; bootUniforms: { uBoot: { value: THREE.Vector4 }; uBootOn: { value: number }; uBootRing: { value: number } } };
  it('are off by default; on, one trail per vehicle on the road, at any zoom, with or without the cars', () => {
    expect(TRAFFIC.cycles).toBe(false); expect(TRAFFIC.boot).toBe(false);
    expect(cyc(layerOn(11).layer).placeCycles(57650)).toBe(0);
    const { layer } = layerOn(11, { ...TRAFFIC, cycles: true, cars: false });
    const n = cyc(layer).placeCycles(57650);
    expect(n).toBe(6);
    expect(cyc(layer).cycles.geometry.drawRange.count).toBe(6 * 8 * 6);
  });
  it('the trail is as long as the vehicle drove: 3 m/s east for 20 s is 60 m; a vehicle that has not moved yet is its mark', () => {
    const { layer } = layerOn(11, { ...TRAFFIC, cycles: true, cycleSeconds: 20 });
    const n = cyc(layer).placeCycles(57650);
    const pos = cyc(layer).cycles.geometry.getAttribute('position').array as Float32Array;
    // per cycle: head at its vertex 0, the trail's end at its vertex 16; the vehicles that left 20 s ago or more have
    // the full 60 m, the one that leaves this second only its mark
    const len = Array.from({ length: n }, (_, c) => Math.hypot(pos[c * 54] - pos[c * 54 + 48], pos[c * 54 + 1] - pos[c * 54 + 49])).sort((x, y) => x - y);
    expect(len[n - 1]).toBeCloseTo(60, 0); expect(len[0]).toBeCloseTo(4.4, 1);
  });
  it('the color is the load of the edge under the vehicle (edge a: 50 / 30 km/h), the same buffers for the same second', () => {
    const a = layerOn(11, { ...TRAFFIC, cycles: true }).layer, b = layerOn(11, { ...TRAFFIC, cycles: true }).layer;
    const n = cyc(a).placeCycles(57650);
    const load = cyc(a).cycles.geometry.getAttribute('aLoad').array as Float32Array;
    expect(load[0]).toBeCloseTo(50 / 30, 4);
    cyc(b).placeCycles(57990); cyc(b).placeCycles(57650);
    for (const name of ['position', 'aNormal', 'aLoad']) expect(Array.from((cyc(b).cycles.geometry.getAttribute(name).array as Float32Array).subarray(0, n * 18))).toEqual(Array.from((cyc(a).cycles.geometry.getAttribute(name).array as Float32Array).subarray(0, n * 18)));
  });
  it('on a node\'s step only the vehicles that pass the node are lit', () => {
    const kx = 111_320 * Math.cos((46.76 * Math.PI) / 180);
    const nodes = { radius_m: 25, slow_index: 2, nodes: [{ id: 'n1', order: 1, name: '', at: [23.5 + 60 / kx, 46.76] as [number, number], conflicts_mean: null, vehicles: 0, to_floresti: 0, queue_minutes: null, peak_index_1min: null, approach_name: null, landmark: null, edges: {} }] };
    const layer = new TrafficSumoLayer({ ...TRAFFIC, cycles: true, node: 'n1' });
    (layer as unknown as { map: unknown }).map = fakeMap(11);
    layer.setData({ ...scenario, nodes });
    // tracks start at x = i * 30: only those whose kept points come within 25 m of x = 60 (i = 2: its start)
    expect(cyc(layer).placeCycles(57650)).toBe(1);
  });
  it('the boot mask follows the scan ring on the scenario\'s clock: dark, then the ring, then all on', () => {
    const { layer } = layerOn(11, { ...TRAFFIC, cycles: true, boot: true });
    const B = cyc(layer).bootUniforms;
    cyc(layer).placeBoot(57700, false);
    expect(B.uBootOn.value).toBe(0);                                  // no scan given: nothing is masked
    layer.setBoot({ mode: 'boot', at: 0, seconds: 5, radius: 11000, width: 400, centre: [], tau: 57600, tauSeconds: 1800 }, [23.5, 46.76]);
    cyc(layer).placeBoot(57600, false); expect([B.uBootOn.value, B.uBootRing.value, B.uBoot.value.z]).toEqual([1, 0, 0]);
    cyc(layer).placeBoot(58200, false); expect(B.uBootOn.value).toBe(1); expect(B.uBootRing.value).toBe(1); expect(B.uBoot.value.z).toBeGreaterThan(0); expect(B.uBoot.value.w).toBe(400);
    cyc(layer).placeBoot(59400, false); expect([B.uBootOn.value, B.uBootRing.value]).toEqual([0, 0]);
    cyc(layer).placeBoot(58200, true); expect(B.uBootOn.value).toBe(0);   // reduced motion: the end state
  });
});
