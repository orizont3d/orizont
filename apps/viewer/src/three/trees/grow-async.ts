import { adoptVariant, hasVariant } from '../ez-trees-layer';
import type { Detail, GrownArrays } from './grow';

/** A variant being grown, so a second call (the step's layer after the
 *  clip's prewarm, map/street-trees.ts prewarmTrees) waits for that worker instead of growing it again. */
const inflight = new Map<string, Promise<void>>();
const keyOf = (v: { name: string; seed: number; detail?: Detail }) => `${v.name}|${v.seed}|${v.detail ?? 'lite'}`;

/** Grows the variants not in the cache yet; resolves with how many came from the worker. */
export async function growVariants(list: { name: string; seed: number; detail?: Detail }[], timeoutMs = 4000): Promise<number> {
  const waiting = list.filter((v) => !hasVariant(v.name, v.seed, v.detail) && inflight.has(keyOf(v))).map((v) => inflight.get(keyOf(v))!);
  const need = list.filter((v) => !hasVariant(v.name, v.seed, v.detail) && !inflight.has(keyOf(v)));
  if (!need.length || typeof Worker === 'undefined') {
    // (a timeout here leaves the layer to grow what is missing itself, as before)
    if (waiting.length) await Promise.race([Promise.all(waiting), new Promise((r) => setTimeout(r, timeoutMs))]);
    return 0;
  }
  let w: Worker | undefined;
  let release = () => {};
  const mine = new Promise<void>((r) => { release = r; });
  for (const v of need) inflight.set(keyOf(v), mine);
  try {
    w = new Worker(new URL('./grow-worker.ts', import.meta.url), { type: 'module' });
    const out = await new Promise<GrownArrays[]>((ok, fail) => {
      const t = setTimeout(() => fail(new Error('timeout')), timeoutMs);
      w!.onmessage = (e: MessageEvent<{ out?: GrownArrays[]; error?: string }>) => { clearTimeout(t); if (e.data.out) ok(e.data.out); else fail(new Error(e.data.error)); };
      w!.onerror = (e) => { clearTimeout(t); fail(new Error(e.message)); };
      w!.postMessage(need);
    });
    need.forEach((v, i) => adoptVariant(v.name, v.seed, out[i], v.detail));
    if (waiting.length) await Promise.race([Promise.all(waiting), new Promise((r) => setTimeout(r, timeoutMs))]);
    return need.length;
  } catch {
    return 0;
  } finally {
    w?.terminate();
    for (const v of need) inflight.delete(keyOf(v));
    release();
  }
}
