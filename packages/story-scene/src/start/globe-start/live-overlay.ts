// The live layers drawn on the start globe (three.js), from live-globe-data.ts (pure): the points in one draw call
// (a small shader gives each its shape: disc, ring, square, diamond, arrow turned along its track), the wind as lines,
// night lights and the daily imagery as images over the Earth. All just above the surface, hidden by the Earth on its
// far side (the depth test), unlit (data, not scenery). Loaded only with the global view on (StartGlobe.tsx).
// A picture is asked once per address and kept for the visit; its load or failure is told to the live status, so the
// panel says "No data" for a picture that did not come instead of "On".
import * as THREE from "three";
import { markLive } from "@orizont3d/viewer/core/live-status";
import { RADIUS, livePoints, liveImages, onSphere, windLines, type GlobeImage, type LiveGlobe } from "./live-globe-data";

/** What the overlay needs of the running globe (engine.ts). */
export interface OverlayHost { scene: THREE.Scene }

const VERT = /* glsl */ `
attribute float aSize; attribute vec3 aColor; attribute float aShape; attribute float aAngle; attribute float aAlpha;
uniform float uPixelRatio;
varying vec3 vColor; varying float vShape; varying float vAngle; varying float vAlpha;
void main() {
  vColor = aColor; vShape = aShape; vAlpha = aAlpha;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // the track is from north, clockwise: north on the screen at this point, from a step along the meridian
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 n = normalize(up - normalize(position) * dot(normalize(position), up) + vec3(1e-6));
  vec4 clipN = projectionMatrix * modelViewMatrix * vec4(position + n * 0.01, 1.0);
  vec2 d = clipN.xy / clipN.w - clip.xy / clip.w;
  // in pixels, not in the clip's units: x times the aspect (a perspective projection: P[1][1] / P[0][0])
  vAngle = radians(aAngle) + atan(d.x * projectionMatrix[1][1] / projectionMatrix[0][0], d.y);
  gl_Position = clip;
  gl_PointSize = aSize * uPixelRatio;
}`;

const FRAG = /* glsl */ `
varying vec3 vColor; varying float vShape; varying float vAngle; varying float vAlpha;
float inside(vec2 p) {
  if (vShape < 0.5) return step(length(p), 0.8);                                   // disc
  if (vShape < 1.5) return step(length(p), 0.9);                                   // ring (its fill is faint)
  if (vShape < 2.5) return step(max(abs(p.x), abs(p.y)), 0.7);                     // square
  if (vShape < 3.5) return step(abs(p.x) + abs(p.y), 0.85);                        // diamond
  float dy = p.y, ax = abs(p.x);                                                   // arrow up, notched tail
  float body = step(-0.9, dy) * step(dy, 0.8) * step(ax, 0.8 * (dy + 0.9) / 1.7);
  float notch = step(0.35, dy) * step(ax, 0.25 * (dy - 0.35) / 0.45);
  return body * (1.0 - notch);
}
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;                                              // y down, as the map's icons
  float s = sin(vAngle), c = cos(vAngle);
  p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);                                 // the shape turned clockwise
  float core = inside(p * 1.18), edge = inside(p);
  if (edge < 0.5) discard;
  vec3 col = core > 0.5 ? vColor : vec3(0.008, 0.027, 0.047);
  float a = vAlpha;
  if (vShape > 0.5 && vShape < 1.5) {                                               // a quake: a ring, its fill at 0.25
    float r = length(p);
    col = vColor;
    a *= r > 0.62 ? 0.95 : 0.25;
  }
  gl_FragColor = vec4(col, a);
}`;

const cache = new Map<string, Promise<THREE.Texture>>();
const loader = new THREE.TextureLoader();
loader.setCrossOrigin("anonymous");
/** One picture per address for the visit; a failure is not kept, so the next switch may try again. */
function picture(url: string): Promise<THREE.Texture> {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((t) => { t.colorSpace = THREE.SRGBColorSpace; return t; });
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

export interface LiveOverlay {
  update(l: LiveGlobe | null): void;
  dispose(): void;
}

/** `onImages`: the pictures drawn now (for the credit line). */
export function attachLiveOverlay(host: OverlayHost, onImages: (inNow: Set<GlobeImage>) => void): LiveOverlay {
  const group = new THREE.Group();
  group.name = "live-layers";
  host.scene.add(group);

  // ---- points ----
  const pointsGeo = new THREE.BufferGeometry();
  const pointsMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    uniforms: { uPixelRatio: { value: Math.min(Math.max(1, window.devicePixelRatio || 1), 2) } } });
  const points = new THREE.Points(pointsGeo, pointsMat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  group.add(points);

  // ---- wind ----
  const windGeo = new THREE.BufferGeometry();
  const windMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
  const wind = new THREE.LineSegments(windGeo, windMat);
  wind.frustumCulled = false;
  wind.renderOrder = 2;
  group.add(wind);

  // ---- pictures ----
  const sphere = new THREE.SphereGeometry(1, 64, 64);
  const images = new Map<GlobeImage, { url: string; mesh: THREE.Mesh | null }>();
  const shown = new Set<GlobeImage>();
  let gone = false;
  const tellImages = () => onImages(new Set(shown));
  const dropImage = (layer: GlobeImage) => {
    const cur = images.get(layer);
    if (cur?.mesh) { group.remove(cur.mesh); (cur.mesh.material as THREE.Material).dispose(); }
    images.delete(layer);
    if (shown.delete(layer)) tellImages();
  };
  const putImage = (layer: GlobeImage, url: string) => {
    if (images.get(layer)?.url === url) return;
    dropImage(layer);
    const slot = { url, mesh: null as THREE.Mesh | null };
    images.set(layer, slot);
    picture(url).then((tex) => {
      if (gone || images.get(layer) !== slot) return;
      const lights = layer === "night-lights";
      // night lights add their light (black adds nothing); the imagery covers the Earth at 0.9, as on the map
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: lights ? 1 : 0.9, blending: lights ? THREE.AdditiveBlending : THREE.NormalBlending });
      const mesh = new THREE.Mesh(sphere, mat);
      mesh.scale.setScalar(lights ? RADIUS.lights : RADIUS.imagery);
      mesh.renderOrder = lights ? 1 : 0;
      slot.mesh = mesh;
      group.add(mesh);
      shown.add(layer);
      markLive(layer, true);
      tellImages();
    }).catch(() => {
      if (gone || images.get(layer) !== slot) return;
      markLive(layer, false);
      tellImages();
    });
  };

  const update = (l: LiveGlobe | null) => {
    // points
    const pts = l ? livePoints(l) : [];
    const pos = new Float32Array(pts.length * 3), col = new Float32Array(pts.length * 3);
    const size = new Float32Array(pts.length), shape = new Float32Array(pts.length), angle = new Float32Array(pts.length), alpha = new Float32Array(pts.length);
    const c = new THREE.Color();
    pts.forEach((p, i) => {
      pos.set(onSphere(p.lat, p.lng, RADIUS.points), i * 3);
      // linear, as the scene's other colours: the composer draws into a linear buffer and its last pass writes sRGB
      // (scene/effects.ts), so the map's sRGB colours come out as they are
      c.set(p.color);
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = p.size; shape[i] = p.shape; angle[i] = p.angle; alpha[i] = p.alpha;
    });
    pointsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    pointsGeo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    pointsGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    pointsGeo.setAttribute("aShape", new THREE.BufferAttribute(shape, 1));
    pointsGeo.setAttribute("aAngle", new THREE.BufferAttribute(angle, 1));
    pointsGeo.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
    points.visible = pts.length > 0;
    // wind
    const lines = l ? windLines(l) : [];
    const wpos = new Float32Array(lines.length * 6), wcol = new Float32Array(lines.length * 6);
    lines.forEach((s, i) => {
      wpos.set([...onSphere(s.a[0], s.a[1], RADIUS.wind), ...onSphere(s.b[0], s.b[1], RADIUS.wind)], i * 6);
      c.set(s.color);
      wcol.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    });
    windGeo.setAttribute("position", new THREE.BufferAttribute(wpos, 3));
    windGeo.setAttribute("color", new THREE.BufferAttribute(wcol, 3));
    wind.visible = lines.length > 0;
    // pictures
    const want = l ? liveImages(l) : [];
    for (const layer of [...images.keys()]) if (!want.some((w) => w.layer === layer)) dropImage(layer);
    for (const w of want) putImage(w.layer, w.url);
  };

  return {
    update,
    dispose: () => {
      gone = true;
      for (const layer of [...images.keys()]) dropImage(layer);
      host.scene.remove(group);
      pointsGeo.dispose(); pointsMat.dispose(); windGeo.dispose(); windMat.dispose(); sphere.dispose();
    },
  };
}
