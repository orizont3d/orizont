import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { fetchScenario, inflate, scenarioOf } from './traffic-data';

// The two tracks the pipeline's encoder wrote (three/traffic-tracks.test.ts): the same bytes on both sides.
const HEX = '534d5431020000000000000000803740e17a14ae47614740cdcc4c3e03000000b01e0400000000003200000069007202000027015e051eff020000009822040019000000000000000a0005000000';
const tracks = Uint8Array.from(HEX.match(/../g)!.map((h) => parseInt(h, 16)));
const flow = { t0: 27000, step: 60, n: 2, edges: [{ id: 'a', osm: 1, name: 'A', lanes: 1, length: 100, free_kmh: 50, coords: [[23.5, 46.76], [23.501, 46.76]], flow: [60, 120], dens: [2, 4], speed: [48, 45] }] };
const manifest = { kind: 'scenario', measured: false, tag: 'base', window_s: [27000, 27120], label: { en: 'Scenario. Not a measurement.', ro: 'Scenariu. Nu este o masuratoare.' }, label_level: { en: 'Estimated (calibrated on speeds)', ro: 'Estimat (calibrat pe viteze)' },
  simulator: { name: 'Eclipse SUMO', version: '1.28.0' }, tracks: { file: 'traffic-tracks-base.bin.gz', vehicles: 2 }, edge_flow: { file: 'edge-flow-base.json.gz', edges: 1 } };
const ab = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
const BASE = 'http://localhost/data/cluj-napoca/traffic/';
function server(files: Record<string, Uint8Array>) {
  const asked: string[] = [];
  const fetcher = async (url: string) => { asked.push(url); const f = files[url.replace(BASE, '')]; return { ok: !!f, status: f ? 200 : 404, arrayBuffer: async () => ab(f ?? new Uint8Array()) }; };
  return { fetcher, asked };
}
const whole = { 'scenario-base.json': enc(manifest), 'traffic-tracks-base.bin.gz': gzipSync(tracks), 'edge-flow-base.json.gz': gzipSync(enc(flow)) };

describe('inflate', () => {
  it('inflates gzip bytes and leaves bytes a host already inflated', async () => {
    expect(new Uint8Array(await inflate(ab(gzipSync(tracks))))).toEqual(tracks);
    expect(new Uint8Array(await inflate(ab(tracks)))).toEqual(tracks);
    expect((await inflate(new ArrayBuffer(0))).byteLength).toBe(0);
  });
});

describe('fetchScenario: the files named by the scenario manifest, beside it', () => {
  it('decodes the tracks and the edge series, and carries the label and its level', async () => {
    const { fetcher, asked } = server(whole);
    const s = await fetchScenario('sumo-base', `${BASE}scenario-base.json`, fetcher);
    // The nodes file beside it is asked for too (missing = every edge drawn)
    expect(asked).toEqual([`${BASE}scenario-base.json`, `${BASE}traffic-tracks-base.bin.gz`, `${BASE}edge-flow-base.json.gz`, `${BASE}nodes-base.json`]);
    expect(s.source).toBe('sumo-base');
    expect(s.tracks.tracks).toHaveLength(2);
    expect(Array.from(s.tracks.tracks[0].t)).toEqual([27000, 27010.5, 27040]);
    expect(s.flow.edges[0].flow).toEqual([60, 120]);
    expect(s.label?.en).toContain('Not a measurement');
    expect(s.level?.en).toBe('Estimated (calibrated on speeds)');
  });
  it('reads files a host serves already inflated', async () => {
    const { fetcher } = server({ ...whole, 'traffic-tracks-base.bin.gz': tracks, 'edge-flow-base.json.gz': enc(flow) });
    expect((await fetchScenario('sumo-base', `${BASE}scenario-base.json`, fetcher)).tracks.tracks).toHaveLength(2);
  });
  it('rejects, naming the file, when one is missing: the map then keeps the hourly model', async () => {
    const { ['traffic-tracks-base.bin.gz']: _gone, ...rest } = whole;
    await expect(fetchScenario('sumo-base', `${BASE}scenario-base.json`, server(rest).fetcher)).rejects.toThrow('traffic-tracks-base.bin.gz answered 404');
    await expect(fetchScenario('sumo-base', `${BASE}scenario-base.json`, server({}).fetcher)).rejects.toThrow('scenario-base.json answered 404');
  });
  it('rejects what is not marked as a scenario, tracks in another format, and an edge file with no series', async () => {
    await expect(fetchScenario('sumo-base', `${BASE}scenario-base.json`, server({ ...whole, 'scenario-base.json': enc({ ...manifest, measured: true }) }).fetcher)).rejects.toThrow('not marked as a scenario');
    await expect(fetchScenario('sumo-base', `${BASE}scenario-base.json`, server({ ...whole, 'scenario-base.json': enc({ ...manifest, tracks: undefined }) }).fetcher)).rejects.toThrow('names no tracks');
    await expect(fetchScenario('sumo-base', `${BASE}scenario-base.json`, server({ ...whole, 'traffic-tracks-base.bin.gz': gzipSync(new Uint8Array(40)) }).fetcher)).rejects.toThrow('SMT1');
    await expect(fetchScenario('sumo-base', `${BASE}scenario-base.json`, server({ ...whole, 'edge-flow-base.json.gz': gzipSync(enc({ edges: [] })) }).fetcher)).rejects.toThrow('no edge series');
  });
});

describe('scenarioOf', () => {
  it('loads a window once, and tries again after a failed load', async () => {
    const gone = server({});
    await expect(scenarioOf('sumo-base', `${BASE}scenario-base.json`, gone.fetcher)).rejects.toThrow('404');
    const ok = server(whole);
    const a = scenarioOf('sumo-base', `${BASE}scenario-base.json`, ok.fetcher), b = scenarioOf('sumo-base', `${BASE}scenario-base.json`, ok.fetcher);
    expect(b).toBe(a);
    expect((await a).tracks.tracks).toHaveLength(2);
    expect(ok.asked).toHaveLength(4); // the scenario, its tracks, its edge series and the nodes beside it
  });
});
