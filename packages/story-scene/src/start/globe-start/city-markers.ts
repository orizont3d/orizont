// The cities on the start globe, drawn with the pulse shader (shaders/pulse.*): a steady glowing core at each city, and
// over it a pulse that flares and sends its shock ring every four seconds, in the warm accent #ff6a00, with the look of
// a strong, shallow quake; additive, so the bloom takes them. Placed at 1.01 of the radius. The names (city-labels.tsx)
// near white on a dark halo, hidden when the city turns away; a click on a city or its name flies there. Under reduced
// motion: the steady cores, no flare.
import * as THREE from "three";
import pulseVertex from "./shaders/pulse.vert?raw";
import pulseFragment from "./shaders/pulse.frag?raw";
import { latLngToVector3 } from "./utils/coordinates";
import { pulseLook } from "./utils/pulse-look";
import { prefersReducedMotion } from "@orizont3d/viewer/core/motion";
import { frozen } from "./utils/frozen";
import type { FrameState } from "./scene/frame";

/** `count`: the place's count ("3 map stories"), shown on hover or focus apart from the name (city-labels.tsx);
 *  without it the name is the whole label. */
export interface HomeCity { id: string; name: string; lng: number; lat: number; count?: string }

/** The labels' buttons by city id (city-labels.tsx fills it; the scene places them each frame). */
export type LabelRefs = { current: Map<string, HTMLButtonElement> };

/** A strong, shallow quake's look, for every city. */
const LOOK = pulseLook(6.5, 10);
const PERIOD = 4;
const _dummy = new THREE.Object3D();

/** The moment of the flare a still frame shows (the clip's end card), so its
 *  cities look as the start's in only=map: the steady core and the flare, its glow 0.4 s past the peak; the focused city
 *  at its peak and half as large again, lit more than the others. */
export const END_FLARE_AT = 1.0, FOCUS_SCALE = 1.5;

/** One instanced set of pulses: the steady cores, or the flares. Null for the flares under reduced motion or still=1
 *  (unless a still holds them at `at`). */
function createPulses(cities: HomeCity[], steady: boolean, accent: string, focus = -1, at?: number) {
  const still = prefersReducedMotion() || frozen();
  if (!steady && still && at === undefined) return null;
  const count = cities.length;
  const births = new Float32Array(count), peaks = new Float32Array(count), deaths = new Float32Array(count);
  const intensities = new Float32Array(count), colors = new Float32Array(count * 3), pulseSpeeds = new Float32Array(count);
  cities.forEach((_, i) => {
    // Steady: born long ago, at its peak for ever. The flare: born at 0, peak at 0.6 s, gone by 2.6 s, every PERIOD.
    births[i] = steady ? -1 : at !== undefined && i === focus ? at - 0.6 : 0; peaks[i] = steady ? 0 : 0.6; deaths[i] = steady ? 1e9 : 2.6;
    intensities[i] = LOOK.intensity * (steady ? 0.45 : 1); pulseSpeeds[i] = LOOK.pulseSpeed;
    // The interface's accent (today's card's outline), not a warm white: apart from the night lights and the sunlit
    // land. Its sRGB values as they are: the shader writes them out unconverted.
    const rgb = new THREE.Color().setStyle(accent).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    colors.set([rgb.r, rgb.g, rgb.b], i * 3);
  });
  const geometry = new THREE.SphereGeometry(0.02, 8, 8);
  const put = (name: string, arr: Float32Array, size: number) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
  put("aBirth", births, 1); put("aPeak", peaks, 1); put("aDeath", deaths, 1);
  put("aIntensity", intensities, 1); put("aColor", colors, 3); put("aPulseSpeed", pulseSpeeds, 1);
  // uFocusId: the shader's focused instance glows twice as bright (the clip's place on its ending); uIdleTime stays 0,
  // so its pulse holds still.
  const uniforms = { uTime: { value: steady ? 10 : at ?? 0 }, uNow: { value: 0 }, uFocusId: { value: focus }, uFocusTime: { value: 0 }, uIdleTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({ vertexShader: pulseVertex, fragmentShader: pulseFragment, uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  cities.forEach((c, i) => {
    latLngToVector3(c.lat, c.lng, 1.01, _dummy.position);
    _dummy.scale.setScalar(LOOK.scale * (steady ? 0.2 : 0.4) * (at !== undefined && i === focus ? FOCUS_SCALE : 1));
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return {
    mesh,
    frame: (elapsed: number) => { if (!steady) uniforms.uTime.value = at ?? (still ? 5 : elapsed % PERIOD); },
    dispose: () => { geometry.dispose(); material.dispose(); mesh.dispose(); },
  };
}

const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3();
/** Whether a point over the globe (unit sphere at the origin) is seen from the camera at `cam`: the segment between
 *  them misses the sphere. The same test for a city's dot and its name, so the name shows whenever the dot does. */
export function seenOverGlobe(at: THREE.Vector3, cam: THREE.Vector3): boolean {
  _d.subVectors(at, cam);
  const t = -cam.dot(_d) / _d.lengthSq();
  if (t <= 0 || t >= 1) return true;
  return _c.copy(cam).addScaledVector(_d, t).lengthSq() >= 1;
}

/** Each frame, every label placed at its city's projection, hidden past the horizon (seen from the camera, a point
 *  of the globe at the origin shows while at . camera > |at|^2). */
function trackLabels(points: { id: string; at: THREE.Vector3 }[], refs: LabelRefs, { camera, size }: FrameState) {
  for (const { id, at } of points) {
    const el = refs.current.get(id);
    if (!el) continue;
    // Shown while the dot is: the dot's own line of sight past the globe.
    const facing = seenOverGlobe(at, camera.position);
    if ((el.dataset.facing === "1") !== facing) {
      el.dataset.facing = facing ? "1" : "0";
      el.tabIndex = facing ? 0 : -1;
    }
    if (!facing) continue;
    _p.copy(at).project(camera);
    const x = ((_p.x + 1) / 2) * size.width;
    el.style.left = `${x}px`;
    el.style.top = `${((1 - _p.y) / 2) * size.height}px`;
    // No room on the right: the name on the dot's left.
    const left = x + el.offsetWidth - 12 > size.width - 8;
    if (el.classList.contains("is-left") !== left) el.classList.toggle("is-left", left);
  }
}

export interface CityMarkerOptions {
  cities: HomeCity[];
  labels: LabelRefs;
  accent?: string;
  /** The steady cores without the flare. */
  steadyOnly?: boolean;
  /** The city drawn brighter (the clip's own place on its ending). */
  focus?: string;
  /** The clip's ending, a still: the flare held at this moment, as the start shows it. */
  flareAt?: number;
}

/** What makes a new set of markers: the cities by content (a new array with the same cities keeps them), the look,
 *  and reduced motion / still=1 (read again whenever the page passes new props, as the first version did). */
export const markersKey = (o: CityMarkerOptions) => [o.cities.map((c) => `${c.id}:${c.lng}:${c.lat}:${c.name}`).join("|"), o.accent ?? "", !!o.steadyOnly, o.focus ?? "", o.flareAt ?? "", prefersReducedMotion() || frozen()].join("#");

export interface CityMarkers {
  /** The instanced meshes, the steady cores first: what a click is tested against. */
  meshes: THREE.InstancedMesh[];
  cities: HomeCity[];
  /** The pulses' time, then the labels' places. */
  frame(f: FrameState): void;
  dispose(): void;
}

/** The markers of `cities`, added to `scene` (none when there are no cities). */
export function createCityMarkers(scene: THREE.Scene, o: CityMarkerOptions): CityMarkers {
  const { cities, labels, accent = "#43d9cd", steadyOnly = false, focus, flareAt } = o;
  if (!cities.length) return { meshes: [], cities, frame: () => {}, dispose: () => {} };
  const focused = focus ? cities.findIndex((c) => c.id === focus) : -1;
  const sets = [createPulses(cities, true, accent, focused, flareAt), ...(steadyOnly ? [] : [createPulses(cities, false, accent, focused, flareAt)])].filter((s) => s !== null);
  for (const s of sets) scene.add(s.mesh);
  const points = cities.map((c) => ({ id: c.id, at: latLngToVector3(c.lat, c.lng, 1.01) }));
  return {
    meshes: sets.map((s) => s.mesh),
    cities,
    frame: (f) => {
      for (const s of sets) s.frame(f.elapsed);
      trackLabels(points, labels, f);
    },
    dispose: () => { for (const s of sets) { scene.remove(s.mesh); s.dispose(); } },
  };
}

const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
/** The markers under a point of the canvas (CSS pixels from its top left), nearest first, as [mesh, city id]. Every
 *  marker counts, also one past the horizon (the globe never stopped a click on a city behind it). */
export function markersAt(m: CityMarkers, camera: THREE.Camera, x: number, y: number, size: { width: number; height: number }): { mesh: THREE.Object3D; id: string }[] {
  if (!m.meshes.length) return [];
  _ndc.set((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  const hits = _ray.intersectObjects(m.meshes, false).filter((h) => h.instanceId !== undefined);
  return hits.map((h) => ({ mesh: h.object, id: m.cities[h.instanceId!].id }));
}
