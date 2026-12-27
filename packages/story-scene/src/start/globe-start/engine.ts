// The running start globe: one renderer on a canvas of its own, the scene (scene/globe-scene.ts), the
// effects, the orbit controls and the view (start-view.ts), in a loop of its own; React only mounts it (StartGlobe.tsx).
// Built as the first version was, so it looks and behaves the same: the renderer's settings (antialias, alpha, high
// performance, up to 2x pixels), the camera (60 degrees, 0.1 to 1000), the controls (rotate and zoom, no pan, no
// damping, the latitude held), and each frame in the same order: the controls, the lights and the cities, the free
// space and the view, the sky and the globe, the effects, the halo over them, then the landing frame's copy.
// A city is picked as before: under the pointer at the press and at the click (the markers only, nearest first).
// Gone for good at dispose: the loop, the listeners, the GPU objects, then the context itself and the canvas.
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";
import { releaseRenderer } from "@orizont3d/viewer/three/renderers";
import { createGlobeScene, type SceneLoadedPart } from "./scene/globe-scene";
import { createEffects } from "./scene/effects";
import type { FrameState } from "./scene/frame";
import { createFreeSpaceView } from "./free-space-view";
import { createStartView, MAX_POLAR, MIN_POLAR, type Flight, type handoffView } from "./start-view";
import { markersAt, type HomeCity, type LabelRefs } from "./city-markers";
import type { PickHost } from "./point-pick";

export interface StartGlobeState { cities: HomeCity[]; accent?: string; still: boolean }

export interface StartGlobeEngine extends PickHost {
  /** The scene, for what is drawn on the globe besides its own parts (live-overlay.ts: the live layers). */
  scene: THREE.Scene;
  /** New props from the page (the markers made again only when the cities or their look change). */
  update(s: StartGlobeState): void;
  /** A city's click or its name's: the globe's flight there (once; the name marked as chosen). */
  fly(id: string): void;
  dispose(): void;
}

export interface StartGlobeEngineOptions extends StartGlobeState {
  labels: LabelRefs;
  onLoaded: (part: SceneLoadedPart) => void;
  onArrive: (id: string, from: ReturnType<typeof handoffView>) => void;
  /** The opening point (start-view.ts; START_VIEW without one), read once. */
  start?: { lng: number; lat: number };
}

/** Up to 2x pixels, at least 1 (as the first version's canvas). */
const dpr = () => Math.min(Math.max(1, window.devicePixelRatio || 1), 2);

export function mountStartGlobe(host: HTMLElement, o: StartGlobeEngineOptions): StartGlobeEngine {
  // The canvas in a box that fills the stage; the pointer is read on the box.
  const box = document.createElement("div");
  Object.assign(box.style, { position: "relative", width: "100%", height: "100%", overflow: "hidden", pointerEvents: "auto" });
  const inner = document.createElement("div");
  Object.assign(inner.style, { width: "100%", height: "100%" });
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  inner.appendChild(canvas);
  box.appendChild(inner);
  host.prepend(box);

  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance", antialias: true, alpha: true });
  const size = { width: 0, height: 0 };
  const measure = () => {
    const r = box.getBoundingClientRect();
    size.width = r.width; size.height = r.height;
  };
  measure();
  renderer.setPixelRatio(dpr());
  renderer.setSize(size.width, size.height);

  const camera = new THREE.PerspectiveCamera(60, size.height ? size.width / size.height : 1, 0.1, 1000);
  camera.position.set(0, 0, 3);
  camera.lookAt(0, 0, 0);

  let state: StartGlobeState = { cities: o.cities, accent: o.accent, still: o.still };
  const world = createGlobeScene({ cities: state.cities, accent: state.accent, labels: o.labels, onLoaded: o.onLoaded });
  const effects = createEffects(renderer, world.scene, camera);
  effects.setSize(size.width, size.height);

  const controls = new OrbitControls(camera);
  controls.enableDamping = false;
  controls.enableRotate = true;
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.target.set(0, 0, 0);
  controls.minPolarAngle = MIN_POLAR;
  controls.maxPolarAngle = MAX_POLAR;
  controls.connect(box);

  const flight: { current: Flight | null } = { current: null };
  const freeSpace = createFreeSpaceView(canvas);
  const view = createStartView({ camera, controls, canvas, size: () => size, still: () => state.still, flight, onArrive: o.onArrive, start: o.start });
  const extra: (() => void)[] = [];

  const fly = (id: string) => {
    const c = state.cities.find((x) => x.id === id);
    if (c && !flight.current) { flight.current = { id, lng: c.lng, lat: c.lat }; o.labels.current.get(id)?.classList.add("is-chosen"); }
  };

  // A city: the marker under the pointer at the press and still under it at the click.
  let pressed: THREE.Object3D[] = [];
  const at = (e: MouseEvent) => { const r = box.getBoundingClientRect(); return markersAt(world.markers(), camera, e.clientX - r.left, e.clientY - r.top, size); };
  const onDown = (e: PointerEvent) => { pressed = at(e).map((h) => h.mesh); };
  const onClick = (e: MouseEvent) => { for (const h of at(e)) if (pressed.includes(h.mesh)) fly(h.id); };
  box.addEventListener("pointerdown", onDown);
  box.addEventListener("click", onClick);

  // The canvas the size of its box (and the camera, the effects with it).
  const resize = () => {
    measure();
    if (!size.width || !size.height) return;
    renderer.setPixelRatio(dpr());
    renderer.setSize(size.width, size.height);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    effects.setSize(size.width, size.height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(box);

  // The loop: the first frame's step is 0, then the seconds since the last one.
  const f: FrameState = { camera, size, elapsed: 0, delta: 0 };
  let last = -1, raf = 0;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (!size.width || !size.height) return;
    const t = now / 1000;
    f.delta = last < 0 ? 0 : t - last;
    f.elapsed += f.delta;
    last = t;
    if (controls.enabled) controls.update();
    world.frameFirst(f);
    freeSpace(f);
    view.frame(f.delta);
    for (const step of extra) step();
    world.frameLast(f);
    effects.render(f.delta);
    world.halo?.render(renderer, camera);
    view.afterDraw();
  };
  raf = requestAnimationFrame(tick);

  return {
    camera,
    canvas,
    scene: world.scene,
    flight,
    addFrame: (step) => { extra.push(step); return () => { const i = extra.indexOf(step); if (i >= 0) extra.splice(i, 1); }; },
    update: (s) => {
      state = s;
      world.setMarkers({ cities: s.cities, accent: s.accent, labels: o.labels });
    },
    fly,
    dispose: () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      box.removeEventListener("pointerdown", onDown);
      box.removeEventListener("click", onClick);
      view.dispose();
      controls.dispose();
      world.dispose();
      effects.dispose();
      releaseRenderer(renderer);
      box.remove();
    },
  };
}
