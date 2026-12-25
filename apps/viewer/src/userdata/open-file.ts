// "Open a file": a File the person picks -> a layer, read in a Worker with the public core's reader (GeoJSON, CSV with
// coordinates, GPX, KML; WGS 84 longitude / latitude only). The bytes go from the file to the Worker and the layer
// lives in memory (registry.ts) until the page closes, or on this device only when the person presses "Keep on this
// device" (keep.ts).
import { ingest } from '@orizont3d/core/userdata/ingest';
import { config } from './config';
import { makeSource, sha256Hex, type UserSource } from '@orizont3d/core/userdata/source';
import type { IngestOptions, IngestResult, Issue, ParsedLayer } from '@orizont3d/core/userdata/types';

/** The file types the chooser offers: the v1 announced ones. The reader still checks the content, never the name
 *  alone, and still reads a KML picked through "All files" (in code, unannounced). */
export const ACCEPT = '.geojson,.json,.csv,.tsv,.txt,.gpx';

let worker: Worker | null = null; let seq = 0;
type Parsed = { result: IngestResult; hash: string };
const pending = new Map<number, (r: Parsed) => void>();

async function parseOffThread(buf: ArrayBuffer, name: string, opts: IngestOptions): Promise<Parsed> {
  if (typeof Worker === 'undefined') { const hash = await sha256Hex(buf); return { result: ingest(buf, name, opts), hash }; }
  if (!worker) {
    worker = new Worker(new URL('./free-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result: IngestResult; hash: string }>) => { pending.get(e.data.id)?.({ result: e.data.result, hash: e.data.hash }); pending.delete(e.data.id); };
    worker.onerror = () => { for (const [, f] of pending) f({ result: { ok: false, issues: [{ code: 'INTERNAL', level: 'error', detail: 'worker' }] }, hash: '' }); pending.clear(); worker?.terminate(); worker = null; };
  }
  const id = ++seq;
  return new Promise((res) => { pending.set(id, res); worker?.postMessage({ id, buf, name, opts }, [buf]); });
}

export type OpenResult = { ok: true; layer: ParsedLayer; source: UserSource } | { ok: false; issues: Issue[] };

/** The person's file -> a layer, or the issues that refuse it. The licence is not asked here: the layer is theirs. */
export async function openFile(file: File, opts: IngestOptions = {}): Promise<OpenResult> {
  const max = opts.limits?.fileBytes ?? config.limits.fileBytes;
  if (file.size > max) return { ok: false, issues: [{ code: 'TOO_BIG', level: 'error', detail: String(max) }] };
  if (file.size === 0) return { ok: false, issues: [{ code: 'EMPTY', level: 'error' }] };
  const { result: r, hash } = await parseOffThread(await file.arrayBuffer(), file.name, opts);
  if (!r.ok) return r;
  return { ok: true, layer: r.layer, source: makeSource({ name: r.layer.name, licence: 'Unknown', origin: { kind: 'file', ref: file.name.slice(0, 120) }, format: r.layer.format, crs: r.layer.crs, features: r.layer.stats.kept, contentHash: hash }) };
}
