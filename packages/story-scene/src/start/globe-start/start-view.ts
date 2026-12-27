// The start globe's view, as the map's globe behaves. It opens on the Atlantic (START_VIEW), north up: the camera is
// placed over that point and the globe stays in its own frame, so the Sun of the moment lights the right half of the
// Earth. Dragging turns it both ways, the camera's latitude held between -60 and +70 degrees so it never tips over.
// Keys: arrows turn it (up / down latitude, left / right longitude), + / - zoom. It turns slowly on its own (1.2
// degrees a second), westward under the camera as the Earth turns; never in only=map nor under reduced motion, and it
// stops for good in this visit at the first drag or key.
import * as THREE from "three";
import type { OrbitControls } from "three-stdlib";
import { latLngToVector3 } from "./utils/coordinates";
import type { Camera } from "@orizont3d/viewer/core/types";
import { HOME_TRANSITION } from "@orizont3d/viewer/core/home-flight";
import { HANDOFF, handoffCamera } from "@orizont3d/viewer/core/handoff";
import { prefersReducedMotion } from "@orizont3d/viewer/core/motion";
import { frozen, onlyMap } from "./utils/frozen";

const DISTANCE = 3;
/** The opening view: the Atlantic seen from latitude 10, longitude -38 (Manhattan and Cluj both in sight). */
export const START_VIEW = { lng: -38, lat: 10 };
const DEG = Math.PI / 180;
/** The old start's slow turn, in degrees a second. */
export const TURN_DEG_PER_S = 1.2;
/** The camera's latitude limits, as OrbitControls polar angles (from the north pole). */
export const MIN_POLAR = (90 - 70) * DEG;
export const MAX_POLAR = (90 + 60) * DEG;
const KEY_STEP = 5 * DEG;
const _offset = new THREE.Vector3();
/** The flight to a city (durations in core/home-flight.ts): the globe turns the city to the
 *  front and comes closer; its last frame then fades out over the map, already on the same view, which flies on. */
/** Where the globe's flight ends, globe radii from the centre. */
const FLIGHT_END = 2.1;
const _q = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _dir = new THREE.Vector3();
export interface Flight { id: string; lng: number; lat: number }

/** The globe's last frame laid over the page, held opaque until the map has drawn the same view (`od:handoff-ready`,
 *  map/use-camera.ts; at most HANDOFF.readyMaxS), then faded out (the planet never gone, the stars never
 *  through it). A click or Esc ends the fade at once. */
function fadeOut(snapshot: HTMLCanvasElement, rect: DOMRect, seconds: number) {
  Object.assign(snapshot.style, { position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, zIndex: "40", pointerEvents: "none" });
  document.body.appendChild(snapshot);
  let anim: Animation | null = null;
  const start = () => {
    window.removeEventListener("od:handoff-ready", start);
    window.clearTimeout(cap);
    if (anim || !snapshot.isConnected) return;
    anim = snapshot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: seconds * 1000, easing: "ease-in-out", fill: "forwards" });
    anim.onfinish = end;
  };
  const cap = window.setTimeout(start, HANDOFF.readyMaxS * 1000);
  window.addEventListener("od:handoff-ready", start);
  const end = () => { window.removeEventListener("od:handoff-ready", start); window.clearTimeout(cap); anim?.cancel(); snapshot.remove(); window.removeEventListener("pointerdown", end, true); window.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") end(); };
  window.addEventListener("pointerdown", end, true);
  window.addEventListener("keydown", onKey, true);
}

/** The MapLibre view that matches the globe seen from `distance` over (lng, lat): its centre there, north up, the zoom
 *  at which MapLibre's globe shows the same outline in its own perspective (core/handoff.ts), and the padding that
 *  puts it where the start globe stands (its camera's zoom and view offset, free-space-view.ts). */
export function handoffView(f: Flight, distance: number, heightPx: number, fovDeg = 60, camZoom = 1, shiftPx = 0): Camera & { padding: { left: number; right: number; top: number; bottom: number } } {
  return handoffCamera(f.lng, f.lat, distance, heightPx, fovDeg, camZoom, shiftPx);
}
const _sph = new THREE.Spherical();

export interface StartViewOptions {
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  canvas: HTMLCanvasElement;
  /** The canvas's size now, CSS pixels. */
  size: () => { width: number; height: number };
  /** No slow turn (only=map, reduced motion), read every frame. */
  still: () => boolean;
  /** A flight asked for (a city's click, a picked point); the view starts it at its next frame. */
  flight: { current: Flight | null };
  onArrive: (id: string, from: ReturnType<typeof handoffView>) => void;
  /** The opening point: START_VIEW unless the page names one. */
  start?: { lng: number; lat: number };
}

export interface StartView {
  /** Each frame, before the scene is drawn: the flight or the slow turn. */
  frame(delta: number): void;
  /** Each frame, after it is drawn: the landing frame's copy for the fade, then the page takes over. */
  afterDraw(): void;
  dispose(): void;
}

export function createStartView({ camera, controls, canvas, size, still, flight, onArrive, start = START_VIEW }: StartViewOptions): StartView {
  let stopped = false;
  let flying: { f: Flight; t: number; from: THREE.Vector3; r0: number } | null = null;
  let landed: Flight | null = null;
  let linkAt = { t: -1, held: false };
  // The view the map takes over: the camera's own field, zoom and view offset (free-space-view.ts) read as they are.
  const landingView = (f: Flight) => {
    const view = camera.view, s = size();
    const shift = view?.enabled ? -view.offsetX * (s.width / view.fullWidth) : 0;
    return handoffView(f, FLIGHT_END, s.height, camera.fov ?? 60, camera.zoom ?? 1, shift);
  };
  // A click or Esc during the globe's flight skips it (to the end view, then the fade).
  const skip = (e: Event) => { if (flying && (!(e instanceof KeyboardEvent) || e.key === "Escape")) flying.t = 1; };
  window.addEventListener("pointerdown", skip, true);
  window.addEventListener("keydown", skip, true);
  // The opening view, once.
  latLngToVector3(start.lat, start.lng, DISTANCE, camera.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);
  controls.update();
  // A drag stops the slow turn for this visit.
  const stop = () => { stopped = true; };
  controls.addEventListener("start", stop);
  // Turn by a step on the sphere around the globe (keys and the slow turn).
  const turn = (dLng: number, dPolar: number, zoom = 1) => {
    _offset.copy(camera.position);
    _sph.setFromVector3(_offset);
    _sph.theta += dLng;
    _sph.phi = THREE.MathUtils.clamp(_sph.phi + dPolar, MIN_POLAR, MAX_POLAR);
    _sph.radius = THREE.MathUtils.clamp(_sph.radius * zoom, controls.minDistance ?? 0, controls.maxDistance ?? Infinity);
    camera.position.setFromSpherical(_sph);
    camera.lookAt(0, 0, 0);
    controls.update();
  };
  // Keys on the page when nothing else has the focus (a click on the globe leaves it there; the ring and the
  // panels keep their own arrows).
  const onKey = (e: KeyboardEvent) => {
    // With the point pick (flag `loc`): the globe itself when it holds the focus (globe-start/point-pick.ts marks it).
    if (e.target !== document.body && !(e.target instanceof HTMLElement && e.target.dataset.globeKeys)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const move: Record<string, [number, number, number]> = {
      ArrowLeft: [-KEY_STEP, 0, 1], ArrowRight: [KEY_STEP, 0, 1], ArrowUp: [0, -KEY_STEP, 1], ArrowDown: [0, KEY_STEP, 1],
      "+": [0, 0, 0.9], "=": [0, 0, 0.9], "-": [0, 0, 1 / 0.9], _: [0, 0, 1 / 0.9],
    };
    const m = move[e.key];
    if (!m) return;
    e.preventDefault();
    stopped = true;
    turn(...m);
  };
  window.addEventListener("keydown", onKey);
  return {
    frame: (delta) => {
      // A flight asked for: from where the camera is, the city turned to the front and the camera closer.
      if (flight.current && !flying) {
        const f = flight.current;
        stopped = true;
        controls.enabled = false;
        if (prefersReducedMotion()) { flight.current = null; onArrive(f.id, landingView(f)); return; }
        flying = { f, t: 0, from: camera.position.clone().normalize(), r0: camera.position.length() };
      }
      const fl = flying;
      if (fl) {
        fl.t = Math.min(1, fl.t + delta / HOME_TRANSITION.globeS);
        const e = fl.t < 0.5 ? 4 * fl.t ** 3 : 1 - (-2 * fl.t + 2) ** 3 / 2;
        latLngToVector3(fl.f.lat, fl.f.lng, 1, _dir);
        _q.setFromUnitVectors(fl.from, _dir.normalize());
        _q0.identity().slerp(_q, e);
        camera.position.copy(fl.from).applyQuaternion(_q0).multiplyScalar(fl.r0 + (FLIGHT_END - fl.r0) * e);
        camera.up.set(0, 1, 0);
        camera.lookAt(0, 0, 0);
        if (fl.t >= 1) { flying = null; flight.current = null; landed = fl.f; }
        return;
      }
      if (still() || stopped) return;
      // The link checked too, twice a second (only=map, still=1): the turn never runs there.
      if (Math.floor(performance.now() / 500) !== linkAt.t) { linkAt = { t: Math.floor(performance.now() / 500), held: onlyMap() || frozen() }; }
      if (linkAt.held) return;
      // The slow turn: the camera goes west, so the Earth turns east under it.
      turn(-TURN_DEG_PER_S * DEG * Math.min(delta, 0.1), 0);
    },
    afterDraw: () => {
      const f = landed;
      if (!f) return;
      landed = null;
      const fade = prefersReducedMotion() ? 0 : HOME_TRANSITION.fadeS;
      if (fade > 0) {
        const copy = document.createElement("canvas");
        copy.width = canvas.width; copy.height = canvas.height;
        copy.getContext("2d")?.drawImage(canvas, 0, 0);
        copy.setAttribute("aria-hidden", "true");
        fadeOut(copy, canvas.getBoundingClientRect(), fade);
      }
      onArrive(f.id, landingView(f));
    },
    dispose: () => {
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("keydown", onKey);
      controls.removeEventListener("start", stop);
    },
  };
}
