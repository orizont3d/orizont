// How long each layer takes on the GPU, with `&perf=1` only. WebGL2's EXT_disjoint_timer_query_webgl2 times a stretch
// of commands on the GPU itself (TIME_ELAPSED, nanoseconds), read back a few frames later without stalling. One query
// at a time (the extension does not nest; MapLibre draws the custom layers one after another), a small pool reused,
// results thrown away when the GPU reports a disjoint (a clock change, a context switch). Without the extension
// (Firefox and Safari often hide it, it can leak timing) nothing is timed and nothing breaks. The figures:
// window.__odGpu = { [layer]: { mean, p95, max, n } } in milliseconds over the last 120 frames, and the console line
// `gpu: ...` once a second, next to perf.ts's own.
import { perfOn } from '../core/perf';

interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
type GL2 = Pick<WebGL2RenderingContext, 'getExtension' | 'createQuery' | 'beginQuery' | 'endQuery' | 'getQueryParameter' | 'getParameter' | 'deleteQuery' | 'QUERY_RESULT' | 'QUERY_RESULT_AVAILABLE'>;

const KEEP = 120;

export class GpuTimer {
  private ext: Ext | null;
  private free: WebGLQuery[] = [];
  private pending: { name: string; q: WebGLQuery }[] = [];
  private open: string | null = null;
  readonly samples = new Map<string, number[]>();

  private gl: GL2;
  constructor(gl: GL2) {
    this.gl = gl;
    this.ext = ((gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null) ?? null);
  }

  get available() { return !!this.ext; }

  /** Times `run` (one layer's draw) under `name`; just runs it without the extension or while another is open. */
  time<T>(name: string, run: () => T): T {
    const gl = this.gl, ext = this.ext;
    if (!ext || this.open) return run();
    const q = this.free.pop() ?? gl.createQuery();
    if (!q) return run();
    this.open = name;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    try { return run(); } finally {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      this.open = null;
      this.pending.push({ name, q });
    }
  }

  /** Reads back what the GPU finished (call once a frame); returns how many results came in. */
  poll(): number {
    const gl = this.gl, ext = this.ext;
    if (!ext || !this.pending.length) return 0;
    const disjoint = !!gl.getParameter(ext.GPU_DISJOINT_EXT);
    let got = 0;
    while (this.pending.length) {
      const p = this.pending[0];
      if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = Number(gl.getQueryParameter(p.q, gl.QUERY_RESULT));
      this.pending.shift(); this.free.push(p.q);
      if (disjoint) continue;
      const a = this.samples.get(p.name) ?? [];
      a.push(ns / 1e6); if (a.length > KEEP) a.shift();
      this.samples.set(p.name, a);
      got++;
    }
    return got;
  }

  /** Per layer: mean, P95 and max milliseconds, and how many frames. */
  stats(): Record<string, { mean: number; p95: number; max: number; n: number }> {
    const out: Record<string, { mean: number; p95: number; max: number; n: number }> = {};
    for (const [k, a] of this.samples) {
      const s = [...a].sort((x, y) => x - y);
      out[k] = { mean: s.reduce((x, y) => x + y, 0) / s.length, p95: s[Math.min(s.length - 1, Math.floor(0.95 * s.length))], max: s[s.length - 1], n: s.length };
    }
    return out;
  }

  dispose() { for (const q of [...this.free, ...this.pending.map((p) => p.q)]) this.gl.deleteQuery(q); this.free = []; this.pending = []; }
}

/** One line for the console: the layers by their mean, the costliest first. */
export const gpuLine = (s: ReturnType<GpuTimer['stats']>) => 'gpu: ' + Object.entries(s).sort((a, b) => b[1].mean - a[1].mean).map(([k, v]) => `${k} ${v.mean.toFixed(2)} ms (p95 ${v.p95.toFixed(2)})`).join(', ');

const timers = new WeakMap<object, GpuTimer>();
let lastLog = 0;
/** A layer's draw timed on its context's timer, only with &perf=1 (otherwise exactly `run()`). */
export function gpuTime<T>(gl: WebGLRenderingContext | WebGL2RenderingContext | undefined, name: string, run: () => T): T {
  if (!gl || !perfOn() || !('createQuery' in gl)) return run();
  let t = timers.get(gl);
  if (!t) { t = new GpuTimer(gl as WebGL2RenderingContext); timers.set(gl, t); }
  t.poll();
  const out = t.time(name, run);
  if (typeof window !== 'undefined') {
    const s = t.stats();
    (window as unknown as { __odGpu?: unknown }).__odGpu = s;
    const now = performance.now();
    if (now - lastLog > 1000 && Object.keys(s).length) { lastLog = now; console.info(gpuLine(s)); }
  }
  return out;
}
