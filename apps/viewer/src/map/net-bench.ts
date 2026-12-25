//  On the map (core/net-bench.ts): only with `?bench=1`, loaded as a chunk of its own (MapView imports it lazily),
// never in the entry. One protocol hook for every tile: the map's transformRequest sends each network or PMTiles tile to
// `odnet://`, which fetches it (or reads it from the archive), counts it per source and gives it back unchanged. A small
// panel: the live counts per source, "Run the 30 s flight" (the tiles reloaded, the flight fixed per place, the frames
// timed) and "Copy results" (a Markdown table with the device, for the E4.9 notes).
// Measured as the map receives them: bytes after the HTTP decompression, PMTiles tiles as read from the archive (its
// header and directories are not counted, its own cache not emptied by "cold"); the app's computed tiles (relief, light,
// radial contours) are not network and are left alone.
import { addProtocol, type AddProtocolAction, type Map as MLMap, type RequestParameters } from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import type { Place } from '../core/types';
import { BENCH_S, benchRoute, count, deviceLine, metered, netRow, newNet, NET_PROTOCOL, prefixesOf, resultsMarkdown, sourceKeyOf, summarizeFrames, totalsOf, unwrapUrl, wrapUrl, type BenchRun, type SourceNet } from '../core/net-bench';

const stats = new Map<string, SourceNet>();
let prefixes: [string, string][] = [];
let stale = true;
let cold = false;
const pm = new Protocol();

function keyOf(m: MLMap, url: string) {
  if (stale) { prefixes = prefixesOf((m.getStyle()?.sources ?? {}) as Record<string, { tiles?: string[]; url?: string }>, location.href); stale = false; }
  return sourceKeyOf(url, prefixes);
}

function hook(m: MLMap) {
  addProtocol(NET_PROTOCOL, async (params: RequestParameters, abort: AbortController) => {
    const url = unwrapUrl(params.url), key = keyOf(m, url);
    const n = stats.get(key) ?? newNet(); stats.set(key, n);
    const t0 = performance.now();
    try {
      if (url.startsWith('pmtiles://')) {
        const r = await pm.tile({ ...params, url }, abort);
        const d = r.data as ArrayBuffer | undefined;
        count(n, { bytes: d?.byteLength ?? 0, ms: performance.now() - t0 });
        return r as Awaited<ReturnType<AddProtocolAction>>;
      }
      const res = await fetch(url, { signal: abort.signal, cache: cold ? 'no-store' : 'default', headers: params.headers as HeadersInit | undefined, credentials: params.credentials });
      if (!res.ok) throw new Error(`${res.status} ${key}`);
      const data = await res.arrayBuffer();
      count(n, { bytes: data.byteLength, ms: performance.now() - t0 });
      return { data, cacheControl: res.headers.get('Cache-Control'), expires: res.headers.get('Expires') };
    } catch (err) {
      count(n, { ms: performance.now() - t0, aborted: (err as Error).name === 'AbortError', error: (err as Error).name !== 'AbortError' });
      throw err;
    }
  });
  m.on('styledata', () => { stale = true; });
  m.on('sourcedata', (e) => { if (e.sourceDataType === 'metadata') stale = true; });
  m.setTransformRequest((url, type) => (metered(url, String(type)) ? { url: wrapUrl(url) } : undefined));
}

const moved = (m: MLMap) => new Promise<void>((r) => m.once('moveend', () => r()));

/** Seconds until every visible tile has arrived, capped so a stalled server cannot hang the run. */
function untilIdle(m: MLMap, capMs: number, fresh = false) {
  const t0 = performance.now();
  return new Promise<number>((resolve) => {
    const timer = setTimeout(() => { m.off('idle', on); resolve(capMs / 1000); }, capMs);
    function on() { clearTimeout(timer); resolve((performance.now() - t0) / 1000); }
    if (!fresh && m.loaded() && m.areTilesLoaded()) on(); else m.once('idle', on);
  });
}

function gpuOf(m: MLMap): string | null {
  try {
    const gl = m.getCanvas().getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : null;
  } catch { return null; }
}

const CSS = `
.od-bench { position: fixed; right: 12px; bottom: 12px; z-index: 9999; max-width: min(560px, calc(100vw - 24px)); max-height: 70vh; overflow: auto;
  background: #15171b; color: #f2f2f2; font: 13px/1.4 system-ui, sans-serif; border: 1px solid #3a3f47; border-radius: 6px; padding: 10px 12px; }
.od-bench h2 { font-size: 14px; margin: 0 0 6px; } .od-bench table { border-collapse: collapse; width: 100%; margin: 6px 0; }
.od-bench th, .od-bench td { text-align: right; padding: 2px 6px; border-bottom: 1px solid #2b2f36; } .od-bench th[scope=row], .od-bench thead th:first-child { text-align: left; }
.od-bench button { font: inherit; background: #ffd479; color: #15171b; border: 0; border-radius: 4px; padding: 4px 10px; margin-right: 6px; cursor: pointer; }
.od-bench button:disabled { opacity: 0.55; cursor: default; } .od-bench :focus-visible { outline: 3px solid #ffd479; outline-offset: 2px; }
.od-bench .od-muted { color: #b9c0c8; } .od-bench[data-folded="1"] .od-body { display: none; }`;

/** Starts the meter and its panel on `m` (once per map). `stopCamera` stops the app's own camera moves before a run. */
export function startBench(m: MLMap, placeOf: () => Place | undefined, stopCamera: () => void) {
  hook(m);
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const box = document.createElement('section');
  box.className = 'od-bench'; box.setAttribute('aria-label', 'Network bench');
  box.innerHTML = `<h2><button type="button" class="od-fold" aria-expanded="true">Network bench</button></h2>
  <div class="od-body">
    <p class="od-muted">Every tile through one hook, per source. The flight: ${BENCH_S} s, fixed per place, tiles reloaded first.</p>
    <table class="od-live"><caption class="od-muted" style="text-align:left">Live, since the last reset</caption><thead><tr><th scope="col">Source</th><th scope="col">Req</th><th scope="col">MB</th><th scope="col">ms mean</th><th scope="col">ms P95</th><th scope="col">Err</th></tr></thead><tbody></tbody></table>
    <p><label><input type="checkbox" class="od-cold"> Cold cache (the browser's HTTP cache bypassed)</label></p>
    <p><button type="button" class="od-run">Run the ${BENCH_S} s flight</button><button type="button" class="od-reset">Reset counts</button><button type="button" class="od-copy" disabled>Copy results</button></p>
    <p class="od-status" aria-live="polite"></p>
    <table class="od-runs"><caption class="od-muted" style="text-align:left">Runs</caption><thead><tr><th scope="col">Run</th><th scope="col">FPS</th><th scope="col">P95 ms</th><th scope="col">&lt;30 fps</th><th scope="col">Req</th><th scope="col">MB</th><th scope="col">Idle s</th></tr></thead><tbody></tbody></table>
  </div>`;
  document.body.append(box);
  const q = <T extends Element>(s: string) => box.querySelector(s) as T;
  const live = q<HTMLTableSectionElement>('.od-live tbody'), runsBody = q<HTMLTableSectionElement>('.od-runs tbody'), status = q<HTMLElement>('.od-status');
  const runBtn = q<HTMLButtonElement>('.od-run'), copyBtn = q<HTMLButtonElement>('.od-copy'), fold = q<HTMLButtonElement>('.od-fold');
  fold.addEventListener('click', () => { const f = box.dataset.folded === '1'; box.dataset.folded = f ? '0' : '1'; fold.setAttribute('aria-expanded', String(f)); });
  q<HTMLButtonElement>('.od-reset').addEventListener('click', () => stats.clear());
  const cell = (v: string | number) => `<td>${v}</td>`;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const timer = window.setInterval(() => {
    if (box.dataset.folded === '1') return;
    const rows = [...stats].map(([k, n]) => netRow(k, n)).sort((a, b) => b.mb - a.mb);
    const t = totalsOf(stats);
    live.innerHTML = rows.map((r) => `<tr><th scope="row">${esc(r.id)}</th>${cell(r.requests)}${cell(r.mb.toFixed(2))}${cell(r.mean.toFixed(0))}${cell(r.p95.toFixed(0))}${cell(r.errors)}</tr>`).join('')
      + `<tr><th scope="row">all</th>${cell(t.requests)}${cell(t.mb.toFixed(2))}${cell('')}${cell('')}${cell(t.errors)}</tr>`;
  }, 1000);
  m.once('remove', () => { window.clearInterval(timer); box.remove(); style.remove(); });

  const runs: BenchRun[] = [];
  let running = false;
  runBtn.addEventListener('click', async () => {
    const place = placeOf();
    if (running || !place) return;
    running = true; runBtn.disabled = true;
    cold = q<HTMLInputElement>('.od-cold').checked;
    try {
      stopCamera();
      const route = benchRoute(place), end = route[route.length - 1];
      status.textContent = 'Loading the start view (the tiles reloaded)...';
      m.jumpTo({ center: end.center, zoom: end.zoom, pitch: end.pitch, bearing: end.bearing });
      for (const [id, s] of Object.entries(m.getStyle()?.sources ?? {})) if (['vector', 'raster', 'raster-dem'].includes(s.type)) { try { m.refreshTiles(id); } catch { /* a source without tiles yet */ } }
      await untilIdle(m, 30000, true);
      stats.clear();
      status.textContent = 'Flying, please do not touch the map...';
      const frames: number[] = [];
      let last = performance.now(), raf = 0;
      const tick = (now: number) => { frames.push(now - last); last = now; raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame((now) => { last = now; raf = requestAnimationFrame(tick); });
      for (const leg of route) {
        const done = moved(m), cam = { center: leg.center, zoom: leg.zoom, pitch: leg.pitch, bearing: leg.bearing, duration: leg.duration, essential: true };
        if (leg.fly) m.flyTo(cam); else m.easeTo({ ...cam, easing: (t) => t * (2 - t) });
        await done;
      }
      status.textContent = 'Waiting for the last tiles...';
      const idle = await untilIdle(m, 20000);
      cancelAnimationFrame(raf);
      const f = summarizeFrames(frames), t = totalsOf(stats);
      const run: BenchRun = { n: runs.length + 1, place: place.id, cold, ...f, requests: t.requests, mb: t.mb, errors: t.errors, idle, sources: [...stats].map(([k, n]) => netRow(k, n)).sort((a, b) => b.mb - a.mb) };
      runs.push(run);
      const tr = document.createElement('tr');
      tr.innerHTML = `<th scope="row">${run.n}. ${esc(run.place)}${cold ? ' (cold)' : ''}</th>${cell(f.fps.toFixed(0))}${cell(f.p95.toFixed(0))}${cell(`${f.slow.toFixed(0)}%`)}${cell(t.requests)}${cell(t.mb.toFixed(1))}${cell(idle.toFixed(1))}`;
      runsBody.append(tr);
      copyBtn.disabled = false;
      status.textContent = `Run ${run.n} done: ${f.fps.toFixed(0)} fps median, P95 ${f.p95.toFixed(0)} ms, ${t.requests} requests, ${t.mb.toFixed(1)} MB.`;
    } catch (err) {
      status.textContent = `Run failed: ${(err as Error).message}`;
    } finally {
      cold = false; running = false; runBtn.disabled = false;
    }
  });
  copyBtn.addEventListener('click', async () => {
    const md = resultsMarkdown(deviceLine(navigator.userAgent, devicePixelRatio, innerWidth, innerHeight, gpuOf(m)), runs);
    try { await navigator.clipboard.writeText(md); status.textContent = 'Results copied (Markdown).'; }
    catch { status.textContent = 'Copy is not available here; the table is in the console.'; console.info(md); }
  });
}
