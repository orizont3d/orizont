// The same figures on window.__odPerf for scripts/check-perf.mjs. Nothing measured without the flag.

import { vitalsNow, type Vitals } from './vitals';

export const perfOn = () => typeof window !== 'undefined' && !!(window as unknown as { __odPerfOn?: boolean }).__odPerfOn;

interface Build { last: number; count: number }
const builds = new Map<string, Build>();
/** A layer's build, timed (only with &perf=1): `perfBuild('roofs', () => ...)`. */
export function perfBuild<T>(name: string, run: () => T): T {
  if (!perfOn()) return run();
  const t0 = performance.now(), out = run(), b = builds.get(name) ?? { last: 0, count: 0 };
  b.last = performance.now() - t0; b.count++; builds.set(name, b);
  return out;
}
/** A build that was not timed in one block (an async one): its duration given. */
export function perfNote(name: string, ms: number) {
  if (!perfOn()) return;
  const b = builds.get(name) ?? { last: 0, count: 0 };
  b.last = ms; b.count++; builds.set(name, b);
}

/** The clip played to its end (scripts/check-perf.mjs waits for it before the next lap); only with &perf=1. */
export function perfDone(done: boolean) {
  if (perfOn()) (window as unknown as { __odClipDone?: boolean }).__odClipDone = done;
}

type Info = { memory: { geometries: number; textures: number }; programs?: unknown[] | null };
const renderers = new Set<{ info: Info }>();
/** A three.js renderer counted (mapRenderer); removed on its release. */
export const perfRenderer = (r: { info: Info }, on = true) => { if (on) renderers.add(r); else renderers.delete(r); };

/** The second's frame times summed up (pure, for the test). */
export function frameStats(ms: number[]) {
  if (!ms.length) return { mean: 0, p95: 0, max: 0, n: 0 };
  const s = [...ms].sort((a, b) => a - b);
  return { mean: s.reduce((a, b) => a + b, 0) / s.length, p95: s[Math.min(s.length - 1, Math.floor(0.95 * s.length))], max: s[s.length - 1], n: s.length };
}

export interface PerfLine { at: string; step: number; ms: number[]; frame: ReturnType<typeof frameStats>; builds: Record<string, Build>; three: { renderers: number; geometries: number; textures: number; programs: number }; heapMB: number | null; map: { sources: number; layers: number; listeners: number } | null; /** LCP, INP, CLS so far (core/vitals.ts). */ vitals: Vitals | null }

/** Starts the measure for `map` (its sources, layers and listeners counted; MapLibre's private `_listeners`). */
/** Every WebGL context the page creates and loses, counted with &perf=1 (browsers keep ~16 live and drop the oldest,
 *  which can be the map's). */
/** The perf probe's clock (ms), for &perf=1 timings outside this file (the render paths never read a wall clock). */
export const perfNow = () => performance.now();

export const glCount = { created: 0, lost: 0, where: [] as string[] };
function countContexts() {
  const proto = HTMLCanvasElement.prototype as unknown as { getContext: (...a: unknown[]) => unknown; __odCounted?: boolean };
  if (proto.__odCounted) return;
  proto.__odCounted = true;
  const seen = new WeakSet<object>(), orig = proto.getContext;
  proto.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) {
    const ctx = orig.apply(this, a);
    if (ctx && typeof a[0] === 'string' && a[0].startsWith('webgl') && !seen.has(ctx as object)) {
      seen.add(ctx as object); glCount.created++;
      glCount.where.push(`${a[0]} ${this.width}x${this.height}${this.classList.contains('maplibregl-canvas') ? ' MAP' : ''} ${(new Error().stack ?? '').split('\n')[2]?.trim().slice(0, 80) ?? ''}`);
      this.addEventListener('webglcontextlost', () => { glCount.lost++; console.warn(`perf: WebGL context LOST (${this.width}x${this.height}${this.classList.contains('maplibregl-canvas') ? ' MAP' : ''}); created ${glCount.created}, lost ${glCount.lost}`); });
    }
    return ctx;
  };
}

export function startPerf(map: { getStyle(): { sources?: object; layers?: unknown[] } | undefined } | null, step: () => number) {
  if (!perfOn() || typeof window === 'undefined') return () => {};
  countContexts();
  (window as unknown as { __odGl: typeof glCount }).__odGl = glCount;
  const frames: number[] = [];
  let last = performance.now(), raf = 0, lastStep = -1;
  const lines: PerfLine[] = [];
  (window as unknown as { __odPerf: PerfLine[] }).__odPerf = lines;
  const tick = () => { const now = performance.now(); frames.push(now - last); last = now; raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
  const report = (why: string) => {
    const st = map?.getStyle();
    const listeners = map ? Object.values((map as unknown as { _listeners?: Record<string, unknown[]> })._listeners ?? {}).reduce((a, l) => a + l.length, 0) : 0;
    const three = [...renderers].reduce((a, r) => ({ renderers: a.renderers + 1, geometries: a.geometries + r.info.memory.geometries, textures: a.textures + r.info.memory.textures, programs: a.programs + (r.info.programs?.length ?? 0) }), { renderers: 0, geometries: 0, textures: 0, programs: 0 });
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const ms = frames.splice(0);
    const line: PerfLine = { at: why, step: lastStep, ms, frame: frameStats(ms), builds: Object.fromEntries([...builds].map(([k, v]) => [k, { ...v }])), three, heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null, map: st ? { sources: Object.keys(st.sources ?? {}).length, layers: st.layers?.length ?? 0, listeners } : null, vitals: vitalsNow() };
    lines.push(line);
    const b = Object.entries(line.builds).map(([k, v]) => `${k} ${v.last.toFixed(1)} ms x${v.count}`).join(', ');
    console.info(`perf ${why}: WebGL contexts created ${glCount.created}, lost ${glCount.lost}`);
    console.info(`perf ${why}: frame mean ${line.frame.mean.toFixed(1)} p95 ${line.frame.p95.toFixed(1)} max ${line.frame.max.toFixed(1)} ms (${line.frame.n}); builds: ${b || '-'}; three: ${three.renderers} renderers, ${three.geometries} geometries, ${three.textures} textures, ${three.programs} programs; heap ${line.heapMB ?? 'n/a'} MB; map: ${line.map ? `${line.map.sources} sources, ${line.map.layers} layers, ${line.map.listeners} listeners` : '-'}`);
  };
  // Each line carries the step it was measured in and that second's frame times (scripts/check-perf.mjs sums a step
  // over all its seconds, not only its first one).
  const timer = window.setInterval(() => { const s = step(), was = lastStep; lastStep = s; report(s !== was ? `step ${s + 1}` : 'second'); }, 1000);
  return () => { cancelAnimationFrame(raf); window.clearInterval(timer); };
}
