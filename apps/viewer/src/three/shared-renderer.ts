import type * as THREE from 'three';
import type { Map as MLMap } from 'maplibre-gl';
import { perfRenderer } from '../core/perf';
import { mapRenderer } from './renderers';

type GL = WebGLRenderingContext | WebGL2RenderingContext;
interface Slot { renderer: THREE.WebGLRenderer; refs: number }
const slots = new WeakMap<GL, Slot>();
/** For the tests: how many renderers were made, and how many are live. */
export const sharedStats = { made: 0, live: 0 };

/** The context's shared renderer (made on the first call), one more reference to it. `make` is for the tests. */
export function sharedMapRenderer(map: MLMap, gl: GL, make: (m: MLMap, g: GL) => THREE.WebGLRenderer = mapRenderer): THREE.WebGLRenderer {
  let s = slots.get(gl);
  if (!s) { s = { renderer: make(map, gl), refs: 0 }; slots.set(gl, s); sharedStats.made++; sharedStats.live++; }
  s.refs++;
  return s.renderer;
}

/** One reference less; with the last, the renderer's programs and caches let go (the context stays: it is the map's)
 *  and it leaves the &perf=1 count. Returns the references left. */
export function releaseSharedRenderer(gl: GL | undefined): number {
  const s = gl ? slots.get(gl) : undefined;
  if (!s || !gl) return 0;
  s.refs--;
  if (s.refs > 0) return s.refs;
  slots.delete(gl);
  sharedStats.live--;
  perfRenderer(s.renderer as never, false);
  s.renderer.dispose();
  return 0;
}

/** A map renderer of its own (not shared) let go the same way (three/renderers.ts). */
export { releaseMapRenderer } from './renderers';
