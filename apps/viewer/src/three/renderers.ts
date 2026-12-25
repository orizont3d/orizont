// The two ways the app makes a Three.js renderer: on MapLibre's own canvas and context (custom layers draw into the
// map's frame, so nothing clears it), or on a canvas of its own inside a dialog (sky, space, diorama, 360).
import * as THREE from 'three';
import { perfRenderer } from '../core/perf';
import type { Map as MLMap } from 'maplibre-gl';
import { canvasDpr } from '../core/pixel-budget';

/** The map's shared renderer, one per GL context. Every layer draws into the same context anyway; they share one
 *  renderer, and each resets its state before drawing (resetState), as with MapLibre drawing in between. */
const shared = new WeakMap<object, THREE.WebGLRenderer>();
const sharedSet = new WeakSet<THREE.WebGLRenderer>();

function makeMapRenderer(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext, antialias: boolean): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias });
  renderer.autoClear = false;
  perfRenderer(renderer);
  return renderer;
}

/** A renderer that shares the map's canvas and GL context; MapLibre clears the frame, the layer only adds to it.
 *  Shared by every layer of the map. A layer that needs a renderer-wide setting (tone mapping, sorting, clipping)
 *  sets it only around its own draw, with `withSettings`. */
export function mapRenderer(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext, antialias = true): THREE.WebGLRenderer {
  let r = shared.get(gl);
  if (!r) { r = makeMapRenderer(map, gl, antialias); shared.set(gl, r); sharedSet.add(r); }
  return r;
}

/** The renderer-wide settings a layer may change for its own draw on the shared renderer. */
export type RendererSettings = Partial<Pick<THREE.WebGLRenderer, 'toneMapping' | 'toneMappingExposure' | 'outputColorSpace' | 'sortObjects' | 'localClippingEnabled'>>;

/** Draws with `settings` on the shared renderer and puts the previous values back after (also when the draw throws),
 *  so the next layer on the map's renderer sees the defaults it expects. */
export function withSettings<T>(renderer: THREE.WebGLRenderer, settings: RendererSettings, draw: () => T): T {
  const r = renderer as unknown as Record<string, unknown>;
  const keys = Object.keys(settings) as (keyof RendererSettings)[];
  const prev = keys.map((k) => r[k]);
  for (const k of keys) r[k] = settings[k];
  try { return draw(); } finally { keys.forEach((k, i) => { r[k] = prev[i]; }); }
}

/** A map renderer let go when its layer is removed. A layer's OWN renderer is disposed (its three.js context-lost
 *  listeners on the canvas, its caches, its &perf=1 entry); the shared one stays for the map's other layers (one per
 *  map, never more). The context stays (it is the map's). */
export function releaseMapRenderer(renderer: THREE.WebGLRenderer | undefined) {
  if (!renderer || sharedSet.has(renderer)) return;
  perfRenderer(renderer as never, false);
  renderer.dispose();
}

/** A renderer with its own canvas, sized w x h at up to 2x pixels (within the pixel budget), added to `host`. */
export function viewRenderer(host: HTMLElement, w: number, h: number, antialias = true): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias });
  renderer.setPixelRatio(canvasDpr(w, h));
  renderer.setSize(w, h);
  host.appendChild(renderer.domElement);
  return renderer;
}

/** Closes a dialog's renderer for good: its GPU objects, then the context itself (browsers keep only ~16 live WebGL
 *  contexts and drop the oldest, which can be the map's), then its canvas. A WebGPU renderer has no WebGL context
 *  to lose; on its WebGL fallback the canvas's own context is lost the same way. */
export function releaseRenderer(renderer: { dispose(): void; domElement: HTMLCanvasElement; forceContextLoss?: () => void }) {
  renderer.dispose();
  if (renderer.forceContextLoss) renderer.forceContextLoss();
  else (renderer.domElement.getContext('webgl2') as WebGL2RenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
  renderer.domElement.remove();
}

/** Starts a dialog's render loop once its scene's shaders are compiled (compileAsync: off the main thread where the
 *  browser has KHR_parallel_shader_compile, so the opening spinner keeps turning instead of the first frame freezing
 *  the page). The time it took is a `performance` measure named "<label>: shaders" (DevTools, Performance panel).
 *  `gone` stops the start if the dialog closed meanwhile; a failed compile still starts (the first frame compiles). */
export function startWhenCompiled(renderer: { compileAsync?: (scene: never, camera: never) => Promise<unknown> }, scene: THREE.Scene, camera: THREE.Camera, label: string, start: () => void, gone: () => boolean) {
  const t0 = performance.now();
  const go = () => {
    try { performance.measure(`${label}: shaders`, { start: t0 }); } catch { /* measure unsupported */ }
    if (!gone()) start();
  };
  if (!renderer.compileAsync) { go(); return; }
  renderer.compileAsync(scene as never, camera as never).then(go, go);
}

/** Keeps a dialog's view the size of its host: the camera's aspect, the renderer, then `extra` (a composer, a bloom). */
export function followHost(host: HTMLElement, camera: THREE.PerspectiveCamera, renderer: { setPixelRatio(v: number): void; setSize(w: number, h: number): void }, extra?: (w: number, h: number) => void): ResizeObserver {
  const observer = new ResizeObserver(() => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(canvasDpr(w, h));
    renderer.setSize(w, h);
    extra?.(w, h);
  });
  observer.observe(host);
  return observer;
}

/** Frees what a scene holds on the GPU: every mesh's geometry and material(s), and with `maps` their textures too
 *  (only for textures the scene owns: shared ones, such as the cloud sprite, are left alone by default). */
export function disposeScene(scene: THREE.Object3D, maps = false) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mat = mesh.material as (THREE.Material & { map?: THREE.Texture }) | (THREE.Material & { map?: THREE.Texture })[] | undefined;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      if (maps) m.map?.dispose();
      m.dispose();
    }
  });
}
