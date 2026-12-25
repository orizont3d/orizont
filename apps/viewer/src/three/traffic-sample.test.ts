import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MercatorCoordinate } from 'maplibre-gl';
import { decodeTracks, positionsAt, toLonLat, type TrackSet } from './traffic-tracks';
import { activeAt, indexTracks, keepFor, SAMPLE_STRIDE, sampleTracks, trackFrame, trackRank } from './traffic-sample';

const track = (t: number[], x: number[], y: number[]) => ({ t: Float64Array.from(t), x: Float64Array.from(x), y: Float64Array.from(y) });
/** A made-up set: `n` vehicles, each driving its own straight line for 100 s, one starting every 7 s. */
function fleet(n: number): TrackSet {
  const tracks = Array.from({ length: n }, (_, i) => {
    const t0 = 1000 + i * 7, a = (i * 2.399963) % (2 * Math.PI), x0 = (i % 17) * 40, y0 = (i % 13) * 55;
    return track([t0, t0 + 40, t0 + 100], [x0, x0 + Math.cos(a) * 400, x0 + Math.cos(a) * 1000], [y0, y0 + Math.sin(a) * 400, y0 + Math.sin(a) * 1000]);
  });
  return { lon0: 23.5, lat0: 46.76, q: 0.2, tracks };
}
const buffers = (n: number) => ({ out: new Float32Array(n * SAMPLE_STRIDE), ids: new Int32Array(n) });
/** The sample as the same triples positionsAt gives, in the tracks' own order. */
function inTrackOrder(out: Float32Array, ids: Int32Array, n: number): number[] {
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => ids[a] - ids[b]).flatMap((i) => [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]]);
}

describe('sampleTracks: the vehicles of one moment', () => {
  const set = fleet(60), ix = indexTracks(set);
  it('gives the positions of positionsAt, at every moment tried', () => {
    const { out, ids } = buffers(60);
    for (const tau of [999, 1000, 1003.5, 1040, 1077.7, 1100, 1250.25, 1413, 1513, 1514]) {
      const n = sampleTracks(ix, tau, out, ids);
      const want = Array.from(positionsAt(set, tau));
      expect(n * 3, `tau ${tau}`).toBe(want.length);
      const got = inTrackOrder(out, ids, n);
      for (let i = 0; i < want.length; i++) expect(got[i]).toBeCloseTo(want[i], 3);
    }
  });
  it('at the edges of a track: on the road from its first second to its last, not before, not after', () => {
    const one = indexTracks({ ...set, tracks: [set.tracks[0]] }), { out, ids } = buffers(1);
    expect(sampleTracks(one, 999.999, out, ids)).toBe(0);
    expect(sampleTracks(one, 1000, out, ids)).toBe(1);
    expect([out[0], out[1]]).toEqual([0, 0]);
    expect(sampleTracks(one, 1100, out, ids)).toBe(1);
    expect(out[0]).toBeCloseTo(set.tracks[0].x[2], 3);
    expect(sampleTracks(one, 1100.001, out, ids)).toBe(0);
  });
  it('at a kept point: the same place from the stretch before and the stretch after', () => {
    const one = indexTracks({ ...set, tracks: [set.tracks[5]] }), { out, ids } = buffers(1);
    const t = set.tracks[5].t[1];
    sampleTracks(one, t - 1e-6, out, ids); const before = [out[0], out[1]];
    sampleTracks(one, t, out, ids); const at = [out[0], out[1]];
    sampleTracks(one, t + 1e-6, out, ids); const after = [out[0], out[1]];
    expect(at[0]).toBeCloseTo(set.tracks[5].x[1], 4);
    expect(before[0]).toBeCloseTo(at[0], 3); expect(after[0]).toBeCloseTo(at[0], 3);
    expect(before[1]).toBeCloseTo(at[1], 3); expect(after[1]).toBeCloseTo(at[1], 3);
  });
  it('a standing vehicle keeps the heading it arrived with (a queue does not turn east)', () => {
    // north for 10 s, standing for 30 s, then east
    const q = indexTracks({ lon0: 23.5, lat0: 46.76, q: 0.2, tracks: [track([0, 10, 40, 50], [0, 0, 0, 80], [0, 100, 100, 100])] }), { out, ids } = buffers(1);
    sampleTracks(q, 5, out, ids); expect(out[2]).toBeCloseTo(Math.PI / 2, 5);
    sampleTracks(q, 25, out, ids); expect(out[2]).toBeCloseTo(Math.PI / 2, 5);
    expect([out[0], out[1]]).toEqual([0, 100]);
    sampleTracks(q, 45, out, ids); expect(out[2]).toBeCloseTo(0, 5);
    // standing from its first second: the heading of the stretch it will take
    const s = indexTracks({ lon0: 23.5, lat0: 46.76, q: 0.2, tracks: [track([0, 30, 40], [0, 0, 0], [0, 0, -50])] });
    sampleTracks(s, 10, out, ids); expect(out[2]).toBeCloseTo(-Math.PI / 2, 5);
  });
  it('`back` puts the model middle behind the tracked front bumper, along the heading', () => {
    const q = indexTracks({ lon0: 23.5, lat0: 46.76, q: 0.2, tracks: [track([0, 10], [0, 0], [0, 100])] }), { out, ids } = buffers(1);
    sampleTracks(q, 5, out, ids, 1, Infinity, 2.2);
    expect(out[0]).toBeCloseTo(0, 5); expect(out[1]).toBeCloseTo(50 - 2.2, 4);
  });
  it('writes into the caller buffers and never past them', () => {
    const { out, ids } = buffers(4);
    expect(sampleTracks(ix, 1100, out, ids)).toBe(4);
    expect(sampleTracks(ix, 1100, out, ids, 1, 2)).toBe(2);
  });
});

describe('the same frame for the same time', () => {
  const set = fleet(200), ix = indexTracks(set);
  it('whatever was sampled before: Play seeks about, the export goes frame by frame', () => {
    const a = buffers(200), b = buffers(200);
    const frames = Array.from({ length: 120 }, (_, f) => 1000 + f * 20);       // the hero step: 20 simulated s per frame
    const inOrder = frames.map((tau) => { const n = sampleTracks(ix, tau, a.out, a.ids, 0.6, 150, 2.2); return { n, out: Array.from(a.out.subarray(0, n * 3)), ids: Array.from(a.ids.subarray(0, n)) }; });
    for (const f of frames.map((_, i) => (i * 53) % frames.length)) {
      const n = sampleTracks(ix, frames[f], b.out, b.ids, 0.6, 150, 2.2);
      expect(n).toBe(inOrder[f].n);
      expect(Array.from(b.ids.subarray(0, n))).toEqual(inOrder[f].ids);
      expect(Array.from(b.out.subarray(0, n * 3))).toEqual(inOrder[f].out);
    }
  });
  it('and from a second index of the same tracks (another session, another device)', () => {
    const a = buffers(200), b = buffers(200), other = indexTracks(fleet(200));
    const n = sampleTracks(ix, 1777.3, a.out, a.ids, 0.35), m = sampleTracks(other, 1777.3, b.out, b.ids, 0.35);
    expect(m).toBe(n);
    expect(Array.from(b.ids.subarray(0, m))).toEqual(Array.from(a.ids.subarray(0, n)));
    expect(Array.from(b.out.subarray(0, m * 3))).toEqual(Array.from(a.out.subarray(0, n * 3)));
  });
});

describe('leaving vehicles out: stable, by each vehicle own rank', () => {
  const set = fleet(400), ix = indexTracks(set);
  const drawn = (tau: number, keep: number, max = Infinity) => { const { out, ids } = buffers(400); const n = sampleTracks(ix, tau, out, ids, keep, max); return new Set(ids.subarray(0, n)); };
  it('the rank is the same on every run (fixed values) and spreads evenly', () => {
    expect([0, 1, 2, 4757].map((i) => trackRank(i).toFixed(6))).toEqual(['0.573398', '0.588394', '0.704134', '0.746005']);
    const r = Array.from({ length: 4758 }, (_, i) => trackRank(i));
    expect(r.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(r.filter((v) => v < 0.35).length / r.length).toBeCloseTo(0.35, 1);
    expect(new Set(r.map((v) => v.toFixed(9))).size).toBe(r.length);
  });
  it('a lower level draws a subset of the higher one, at every moment', () => {
    for (const tau of [1100, 1500, 2200, 3000, 3700]) {
      const all = drawn(tau, 1), most = drawn(tau, 0.6), some = drawn(tau, 0.35), few = drawn(tau, 0.2);
      for (const id of few) expect(some.has(id)).toBe(true);
      for (const id of some) expect(most.has(id)).toBe(true);
      for (const id of most) expect(all.has(id)).toBe(true);
      expect(few.size).toBeLessThan(all.size);
    }
  });
  it('a vehicle is drawn for its whole trip or not at all (no flicker as others come and go)', () => {
    const kept = new Set<number>(), seen = new Set<number>();
    for (let tau = 1000; tau <= 3900; tau += 3.3) {
      const all = drawn(tau, 1), some = drawn(tau, 0.35);
      for (const id of all) { seen.add(id); if (some.has(id)) kept.add(id); else expect(kept.has(id), `vehicle ${id} at ${tau}`).toBe(false); }
    }
    for (const id of kept) expect(ix.rank[id]).toBeLessThan(0.35);
    expect(kept.size).toBeGreaterThan(0);
    expect(kept.size).toBeLessThan(seen.size);
  });
  it('the limit of instances drops the highest ranks first, the same ones every time', () => {
    const all = drawn(2000, 1), capped = drawn(2000, 1, 5);
    expect(all.size).toBeGreaterThan(5);
    expect(capped.size).toBe(5);
    const lowest = [...all].sort((a, b) => ix.rank[a] - ix.rank[b]).slice(0, 5);
    expect([...capped].sort()).toEqual(lowest.sort());
  });
  it('keepFor fits the busiest moment into the limit with one share for the whole window', () => {
    expect(ix.peak).toBe(Math.max(...Array.from({ length: 600 }, (_, k) => activeAt(ix, 1000 + k * 5))));
    expect(keepFor(ix, 1, ix.peak * 2)).toBe(1);
    expect(keepFor(ix, 1, ix.peak / 2)).toBeCloseTo(0.5, 6);
    expect(keepFor(ix, 0.2, ix.peak / 2)).toBe(0.2);
    expect(ix.window).toEqual({ t0: 1000, t1: 1000 + 399 * 7 + 100 });
  });
});

describe('trackFrame: the tracks plane to a layer metres', () => {
  it('lands where MapLibre puts the same lon / lat (three/layer-camera.ts localFrame)', () => {
    const set = { lon0: 23.5, lat0: 46.76 };
    for (const centre of [{ lng: 23.5, lat: 46.76 }, { lng: 23.59, lat: 46.77 }]) {
      const to = trackFrame(set, centre), o = MercatorCoordinate.fromLngLat(centre, 0), s = o.meterInMercatorCoordinateUnits(), out = [0, 0];
      for (const [x, y] of [[0, 0], [5200, -3100], [-3400, 1650], [11000, 4400]]) {
        const [lng, lat] = toLonLat({ ...set, q: 0.2, tracks: [] }, x, y);
        const p = MercatorCoordinate.fromLngLat([lng, lat], 0);
        to(x, y, out);
        expect(out[0]).toBeCloseTo((p.x - o.x) / s, 2);
        expect(out[1]).toBeCloseTo(-(p.y - o.y) / s, 2);
      }
    }
  });
});

// The published scenario, when it is beside the place (data/ is not in the repository). The vehicle count and the digest are
// read from the scenario's own record (scenario-pm.json), not typed here; the peak is not recorded there, so it is counted
// from the file and pinned to that digest: a rebuilt file with another digest fails on the digest first.
const REAL = new URL('../../../../data/cluj-napoca/traffic/traffic-tracks-pm.bin.gz', import.meta.url);
const RECORD = new URL('../../../../data/cluj-napoca/traffic/scenario-pm.json', import.meta.url);
const PEAK_PM = 1195;
describe.skipIf(!existsSync(REAL) || !existsSync(RECORD))('the afternoon window as published', () => {
  it('decodes, matches its scenario record, peaks at 1,195 vehicles, and one frame samples in well under a millisecond per hundred vehicles', () => {
    const record = JSON.parse(readFileSync(RECORD, 'utf8')) as { tracks: { vehicles: number }; files: Record<string, { bytes: number; sha256_16: string }> };
    const file = readFileSync(REAL);
    const want = record.files['traffic-tracks-pm.bin.gz'];
    expect(file.length).toBe(want.bytes);
    expect(createHash('sha256').update(file).digest('hex').slice(0, 16)).toBe(want.sha256_16);
    const raw = gunzipSync(file);
    const set = decodeTracks(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
    const ix = indexTracks(set);
    expect(set.tracks.length).toBe(record.tracks.vehicles);
    expect(ix.peak).toBe(PEAK_PM);
    expect(ix.window).toEqual({ t0: 57540, t1: 64860 });
    const { out, ids } = buffers(1500);
    const n = sampleTracks(ix, 62000, out, ids, 1, 1500, 2.2);
    expect(n).toBe(activeAt(ix, 62000));
    expect(n * 3).toBe(positionsAt(set, 62000).length);
    const t0 = performance.now();
    for (let k = 0; k < 200; k++) sampleTracks(ix, 57600 + k * 36, out, ids, 1, 1500, 2.2);
    const ms = (performance.now() - t0) / 200;
    const points = set.tracks.reduce((s, t) => s + t.t.length, 0);
    console.info(`traffic pm: ${set.tracks.length} vehicles, ${points} points (${(points * 24 / 1e6).toFixed(1)} MB decoded), peak ${ix.peak}, ${ms.toFixed(3)} ms per frame sampled`);
    expect(ms).toBeLessThan(8);
  });
});
