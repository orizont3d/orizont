// The network seen per source, and a fixed bench
// flight, for the E4.9 performance gate. With `?bench=1` (dev and measuring only; map/net-bench.ts, a lazy chunk): every
// tile request of the map goes through one protocol hook (`odnet://`, set by the map's transformRequest), which counts
// per source the requests, the bytes, the latency (mean and P95) and the errors; a 30 s flight fixed per place (derived
// from the place's own centre, box and camera, so the same place always flies the same route and two places are
// comparable), with the tiles reloaded before it; "Copy results" puts a Markdown table with the device on the clipboard.
// Pure here: the keys, the counters, the route, the frame summary, the table. Nothing runs without the flag.
import { frameStats } from './perf';

export interface SourceNet { requests: number; bytes: number; ms: number; lat: number[]; errors: number; aborted: number }
export const newNet = (): SourceNet => ({ requests: 0, bytes: 0, ms: 0, lat: [], errors: 0, aborted: 0 });

/** The protocol of the hook. A tile URL `u` becomes `odnet://` + `u` (pmtiles:// and https:// alike). */
export const NET_PROTOCOL = 'odnet';
export const wrapUrl = (url: string) => `${NET_PROTOCOL}://${url}`;
export const unwrapUrl = (url: string) => (url.startsWith(`${NET_PROTOCOL}://`) ? url.slice(NET_PROTOCOL.length + 3) : url);
/** Which requests the hook takes: tiles over the network or from a PMTiles archive; the app's computed tiles
 *  (odrelief://, odlight://, od-radial://) and everything else (style, glyphs, sprites, TileJSON) are left alone. */
export const metered = (url: string, type: string) => type === 'Tile' && /^(https?|pmtiles):\/\//.test(url);

/** The prefixes that name a source, from the style's sources: each tile template up to its first `{`, and a TileJSON
 *  or PMTiles `url` (the tiles it lists start with it). Longest first, so the most specific wins. */
export function prefixesOf(sources: Record<string, { tiles?: string[]; url?: string }>, base = ''): [string, string][] {
  const out: [string, string][] = [];
  const abs = (u: string) => { try { return /^[a-z]+:\/\//.test(u) ? u : new URL(u, base || 'http://localhost/').href; } catch { return u; } };
  for (const [id, s] of Object.entries(sources)) {
    for (const t of s.tiles ?? []) out.push([t.split('{')[0], id]);
    if (s.url) {
      out.push([s.url, id]);
      // pmtiles://<relative url>: its tiles come back with the archive's URL as written and as resolved.
      if (s.url.startsWith('pmtiles://')) out.push([`pmtiles://${abs(s.url.slice(10))}`, id]);
    }
  }
  return out.filter(([p]) => p.length > 0).sort((a, b) => b[0].length - a[0].length);
}

/** The source a tile URL belongs to: the longest prefix that matches, else the host (or the archive's file name). */
export function sourceKeyOf(url: string, prefixes: [string, string][]): string {
  for (const [p, id] of prefixes) if (url.startsWith(p)) return id;
  const m = /^pmtiles:\/\/(?:.*\/)?([^/]+\.pmtiles)/.exec(url);
  if (m) return m[1];
  try { return new URL(url).host || url; } catch { return url; }
}

/** One request counted: its bytes and milliseconds, or an error / an abort (an abort is the map moving on, not a fault). */
export function count(n: SourceNet, r: { bytes?: number; ms: number; error?: boolean; aborted?: boolean }) {
  n.requests++;
  if (r.aborted) { n.aborted++; return; }
  if (r.error) { n.errors++; return; }
  n.bytes += r.bytes ?? 0; n.ms += r.ms; n.lat.push(r.ms);
}

const p95 = (v: number[]) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(0.95 * s.length))]; };

/** A source's row: requests, MB, latency mean and P95 (ms, over the answered requests), errors, aborts. */
export function netRow(id: string, n: SourceNet) {
  const ok = n.lat.length;
  return { id, requests: n.requests, mb: n.bytes / 1048576, mean: ok ? n.ms / ok : 0, p95: p95(n.lat), errors: n.errors, aborted: n.aborted };
}

export function totalsOf(all: Map<string, SourceNet>) {
  let requests = 0, bytes = 0, errors = 0;
  for (const n of all.values()) { requests += n.requests; bytes += n.bytes; errors += n.errors; }
  return { requests, mb: bytes / 1048576, errors };
}

/** The frames of a run: the median as fps, the P95 and the worst frame time (core/perf.ts frameStats), the share of frames
 *  slower than 30 fps. A gap over 1 s (a hidden tab) is not a frame. */
export function summarizeFrames(deltas: number[]) {
  const d = deltas.filter((x) => x < 1000);
  if (!d.length) return { fps: 0, p95: 0, max: 0, slow: 0, frames: 0 };
  const s = [...d].sort((a, b) => a - b), f = frameStats(d);
  return { fps: 1000 / s[Math.floor(s.length / 2)], p95: f.p95, max: f.max, slow: (d.filter((x) => x > 1000 / 30).length / d.length) * 100, frames: d.length };
}

export interface Leg { center: [number, number]; zoom: number; pitch: number; bearing: number; duration: number; fly?: boolean }

/** The bench's seconds: fixed, the same for every place and every run. */
export const BENCH_S = 30;

export function benchRoute(place: { center: [number, number]; bbox: [number, number, number, number]; camera: { zoom: number; pitch: number; bearing: number } }): Leg[] {
  const [cx, cy] = place.center, [w, s, e, n] = place.bbox, z = place.camera.zoom, b = place.camera.bearing;
  const toward = (x: number, y: number): [number, number] => [cx + (x - cx) * 0.25, cy + (y - cy) * 0.25];
  const zz = (dz: number) => Math.min(18, z + dz), dur = (BENCH_S * 1000) / 5, br = (d: number) => (b + d) % 360;
  return [
    { center: [cx, cy], zoom: zz(1), pitch: 60, bearing: br(60), duration: dur },
    { center: toward(e, n), zoom: zz(1.5), pitch: 65, bearing: br(150), duration: dur },
    { center: toward(w, s), zoom: zz(1), pitch: 55, bearing: br(240), duration: dur, fly: true },
    { center: [cx, cy], zoom: zz(2), pitch: 65, bearing: br(330), duration: dur },
    { center: [cx, cy], zoom: z, pitch: Math.min(65, place.camera.pitch), bearing: b, duration: dur },
  ];
}

export interface BenchRun { n: number; place: string; cold: boolean; fps: number; p95: number; max: number; slow: number; requests: number; mb: number; errors: number; idle: number; sources: ReturnType<typeof netRow>[] }

const f0 = (x: number) => x.toFixed(0), f1 = (x: number) => x.toFixed(1);

/** The results as Markdown: the device line, one row per run, and the last run's sources (for the E4.9 notes). */
export function resultsMarkdown(device: string, runs: BenchRun[]): string {
  const lines = [
    `Device: ${device}`,
    '',
    '| Run | Place | Cache | FPS median | P95 ms | Max ms | <30 fps | Requests | MB | Errors | Idle s |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...runs.map((r) => `| ${r.n} | ${r.place} | ${r.cold ? 'cold' : 'warm'} | ${f0(r.fps)} | ${f0(r.p95)} | ${f0(r.max)} | ${f0(r.slow)}% | ${r.requests} | ${f1(r.mb)} | ${r.errors} | ${f1(r.idle)} |`),
  ];
  const last = runs[runs.length - 1];
  if (last?.sources.length) {
    lines.push('', `Run ${last.n} per source:`, '', '| Source | Requests | MB | Latency mean ms | Latency P95 ms | Errors | Aborted |', '|---|---|---|---|---|---|---|');
    for (const s of last.sources) lines.push(`| ${s.id} | ${s.requests} | ${s.mb.toFixed(2)} | ${f0(s.mean)} | ${f0(s.p95)} | ${s.errors} | ${s.aborted} |`);
  }
  return lines.join('\n');
}

/** The device line: the browser's platform part, the pixel ratio, the viewport, the GL renderer where the browser says. */
export function deviceLine(ua: string, dpr: number, w: number, h: number, gpu: string | null) {
  const plat = /\(([^)]+)\)/.exec(ua)?.[1] ?? ua;
  const browser = /(Firefox|Edg|Chrome|Safari)\/[\d.]+/.exec(ua)?.[0] ?? '';
  return `${plat}${browser ? `, ${browser}` : ''}, ${dpr.toFixed(2)}x, ${w}x${h} CSS px${gpu ? `, GPU ${gpu}` : ''}`;
}
