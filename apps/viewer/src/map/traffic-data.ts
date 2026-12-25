// The scenario's files, loaded once per window. A place names a window as a source (place.json sources `traffic-pm` /
// `traffic-base`): the URL of the scenario's own manifest (written by pipeline/sources/traffic_sumo.py `publish`),
// which names the two files beside it (the vehicles' tracks, SMT1 gzip, and the per-edge series, JSON gzip) and
// carries the scenario's label, level, window and simulator. A SCENARIO, NOT A MEASUREMENT. Nothing is made up when a
// file is missing: the promise rejects and the map keeps the hourly model.
import { decodeTracks, type TrackSet } from '../three/traffic-tracks';
import { type EdgeFlowFile } from '../three/traffic-edges';
import { type TrafficSource } from '../core/traffic-source';

export interface ScenarioManifest {
  kind?: string; measured?: boolean; tag?: string;
  label?: { ro: string; en: string }; label_level?: { ro: string; en: string };
  window_s?: [number, number];
  simulator?: { name: string; version: string };
  tracks?: { file: string; vehicles?: number };
  edge_flow?: { file: string; edges?: number };
}
export interface TrafficNode {
  id: string; order: number; name: string; at: [number, number]; conflicts_mean: number | null; vehicles: number; to_floresti: number;
  queue_minutes: number | null; peak_index_1min: number | null; approach_name: string | null;
  landmark: { name: string; at: [number, number] | null } | null; edges: Record<string, number>;
}
export interface NodesFile { radius_m: number; slow_index: number; nodes: TrafficNode[]; /** the two directions of a street, paired (traffic_nodes.py) */ opposite?: Record<string, string> }
export interface LoadedScenario { source: TrafficSource; manifest: ScenarioManifest; tracks: TrackSet; flow: EdgeFlowFile; label?: { ro: string; en: string }; level?: { ro: string; en: string }; nodes?: NodesFile }

/** The bytes inflated when they are gzip (their first two bytes say so); as they are otherwise (a host that already
 *  inflated them on the way, Content-Encoding: gzip). */
export async function inflate(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf);
  if (b.length < 2 || b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

const text = (buf: ArrayBuffer) => new TextDecoder().decode(buf);

/** A scenario from its manifest's URL. Rejects, with the file's name, when one is missing or is not what it says. */
export async function fetchScenario(source: TrafficSource, manifestUrl: string, fetcher: Fetcher = (u) => fetch(u)): Promise<LoadedScenario> {
  const get = async (url: string) => {
    const r = await fetcher(url);
    if (!r.ok) throw new Error(`traffic scenario: ${url} answered ${r.status}`);
    return inflate(await r.arrayBuffer());
  };
  const manifest = JSON.parse(text(await get(manifestUrl))) as ScenarioManifest;
  if (manifest.kind !== 'scenario' || manifest.measured !== false) throw new Error(`traffic scenario: ${manifestUrl} is not marked as a scenario`);
  if (!manifest.tracks?.file || !manifest.edge_flow?.file) throw new Error(`traffic scenario: ${manifestUrl} names no tracks or edge series`);
  const beside = (file: string) => new URL(file, manifestUrl).href;
  const [tracksBuf, flowBuf] = await Promise.all([get(beside(manifest.tracks.file)), get(beside(manifest.edge_flow.file))]);
  const tracks = decodeTracks(tracksBuf);
  const flow = JSON.parse(text(flowBuf)) as EdgeFlowFile;
  if (!Array.isArray(flow.edges) || !(flow.n > 0) || !(flow.step > 0)) throw new Error(`traffic scenario: ${manifest.edge_flow.file} carries no edge series`);
  // The nodes: beside the scenario as nodes-<tag>.json; missing = the node steps draw every edge.
  let nodes: NodesFile | undefined;
  const tag = /scenario-(\w+)\.json/.exec(manifestUrl)?.[1];
  if (tag) {
    try { const r = await fetcher(beside(`nodes-${tag}.json`)); if (r.ok) nodes = JSON.parse(text(await r.arrayBuffer())) as NodesFile; }
    catch { nodes = undefined; }
  }
  return { source, manifest, tracks, flow, label: manifest.label, level: manifest.label_level, nodes };
}

const loaded = new Map<string, Promise<LoadedScenario>>();
/** The scenario of a manifest URL, loaded once (a failed load is forgotten, so the next ask tries again). */
export function scenarioOf(source: TrafficSource, manifestUrl: string, fetcher?: Fetcher): Promise<LoadedScenario> {
  let p = loaded.get(manifestUrl);
  if (!p) {
    p = fetchScenario(source, manifestUrl, fetcher);
    loaded.set(manifestUrl, p);
    p.catch(() => { if (loaded.get(manifestUrl) === p) loaded.delete(manifestUrl); });
  }
  return p;
}
