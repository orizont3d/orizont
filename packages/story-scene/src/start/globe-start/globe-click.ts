// In the public build a place's name and its dot answer a click, and now the rest of the Earth does too:
// - a click near a place (40 px) flies there; elsewhere a small note, not modal, by the click: "No map stories here yet",
//   the places with stories as buttons, the nearest first, and a close button (Escape closes it too);
// - when the visitor lets the globe go (a drag, the wheel), the globe turns on until no place with stories stands
// under the left panel (at once under reduced motion). A place's own click wins (engine.ts): these wait a tick and
// leave a flight already asked for. Drags are not clicks. A click on an empty spot opens the point's own map (the
// `loc` path); the note stays as the fallback where the point cannot be opened. The empty spot goes through one
// function, `emptyGlobeClick`: it asks `openPoint` first when one is given (true = the point opened; StartGlobe.tsx
// passes the globe's flight to the point) and shows the note otherwise.
import * as THREE from "three";
import { latLngToVector3, vector3ToLatLng } from "./utils/coordinates";
import { seenOverGlobe, type HomeCity } from "./city-markers";
import type { StartGlobeEngine } from "./engine";
import { prefersReducedMotion } from "@orizont3d/viewer/core/motion";
import type { Lang } from "@orizont3d/viewer/core/types";

const T: Record<Lang, { none: string; places: string; close: string }> = {
  en: { none: "No map stories here yet.", places: "Places with map stories:", close: "Close" },
  ro: { none: "Încă nu sunt povești pe hartă aici.", places: "Locuri cu povești pe hartă:", close: "Închide" },
};

const DRAG_PX = 6, NEAR_PX = 40, DEG = Math.PI / 180;
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1);
const Y = new THREE.Vector3(0, 1, 0);
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), _hit = new THREE.Vector3(), _v = new THREE.Vector3();

/** The great-circle angle between two points (degrees in, radians out). */
function between(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const a = Math.sin(((lat2 - lat1) * DEG) / 2) ** 2 + Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(((lng2 - lng1) * DEG) / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** The place's dot on the screen (px in the canvas), or null when it is behind the Earth. */
function onScreen(c: HomeCity, camera: THREE.Camera, w: number, h: number): { x: number; y: number } | null {
  const at = latLngToVector3(c.lat, c.lng, 1.01, new THREE.Vector3());
  if (!seenOverGlobe(at, camera.position)) return null;
  _v.copy(at).project(camera);
  return { x: ((_v.x + 1) / 2) * w, y: ((1 - _v.y) / 2) * h };
}

/** The left panel's box in the canvas (the places' panel or the place card standing there), or null (a phone's sheet). */
function leftPanel(canvas: HTMLCanvasElement): DOMRect | null {
  const r = canvas.getBoundingClientRect();
  for (const el of document.querySelectorAll<HTMLElement>(".panel.home, .start-card")) {
    const b = el.getBoundingClientRect();
    if (!b.width || getComputedStyle(el).display === "none") continue;
    if (b.left - r.left < 120 && b.right - r.left < r.width * 0.6 && b.height > r.height * 0.3) return new DOMRect(b.left - r.left, b.top - r.top, b.width, b.height);
  }
  return null;
}

/** Opens a point's own map; true when it did, false where it cannot (no data there, outside the coverage). */
export type OpenPoint = (at: { lng: number; lat: number }) => boolean | Promise<boolean>;
export interface GlobeClick { lang: Lang; cities: () => HomeCity[]; openPoint?: OpenPoint }

/** Turns the click on the Earth and the panel kept clear on; returns what turns them off. */
export function attachGlobeClick(g: StartGlobeEngine, o: GlobeClick): () => void {
  const { camera, canvas, flight } = g;
  const stage = canvas.parentElement?.parentElement?.parentElement ?? canvas.parentElement;
  const t = T[o.lang];
  let down: { x: number; y: number } | null = null;
  let note: HTMLElement | null = null;
  const closeNote = () => { note?.remove(); note = null; };
  const size = () => { const r = canvas.getBoundingClientRect(); return { r, w: r.width, h: r.height }; };

  // ---- the click anywhere ----
  const showNote = (x: number, y: number, list: HomeCity[]) => {
    closeNote();
    const el = document.createElement("div");
    el.className = "sg-globe-note panel";
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", t.none);
    const p = document.createElement("p");
    p.setAttribute("role", "status");
    p.textContent = `${t.none} ${t.places}`;
    el.appendChild(p);
    const row = document.createElement("div");
    row.className = "sg-globe-note-places";
    for (const c of list) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sg-globe-note-place";
      b.textContent = c.count ? `${c.name} · ${c.count}` : c.name;
      b.addEventListener("click", () => { closeNote(); g.fly(c.id); });
      row.appendChild(b);
    }
    el.appendChild(row);
    const x0 = document.createElement("button");
    x0.type = "button";
    x0.className = "sg-globe-note-close";
    x0.setAttribute("aria-label", t.close);
    x0.title = t.close;
    x0.textContent = "×";
    x0.addEventListener("click", closeNote);
    el.appendChild(x0);
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closeNote(); } });
    stage?.appendChild(el);
    note = el;
    // by the click, inside the stage, above a phone's bottom panel
    const { w, h } = size();
    const panelTop = Math.min(...[...document.querySelectorAll<HTMLElement>(".panel.home, .start-card")].map((p2) => p2.getBoundingClientRect()).filter((b) => b.width && b.top > h / 2).map((b) => b.top - canvas.getBoundingClientRect().top), h);
    const left = Math.min(Math.max(8, x + 12), w - el.offsetWidth - 8);
    const top = Math.min(Math.max(8, y + 12), panelTop - el.offsetHeight - 8);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(Math.max(8, top))}px`;
  };
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const onClick = (e: MouseEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_PX) return;
    const { r, w, h } = size();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    _ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    _ray.setFromCamera(_ndc, camera);
    if (!_ray.ray.intersectSphere(SPHERE, _hit)) { closeNote(); return; }   // the sky beside the Earth
    const { lat, lng } = vector3ToLatLng(_hit.x, _hit.y, _hit.z);
    const cities = o.cities();
    if (!cities.length) return;
    // the nearest first: on the screen when within NEAR_PX of a dot, else on the Earth
    const near = cities.map((c) => ({ c, s: onScreen(c, camera, w, h) })).filter((p) => p.s && Math.hypot(p.s.x - x, p.s.y - y) <= NEAR_PX);
    const byEarth = [...cities].sort((a, b) => between(lat, lng, a.lat, a.lng) - between(lat, lng, b.lat, b.lng));
    window.setTimeout(() => {
      if (flight.current) return;                                         // a place's own click already flies
      if (near.length) { closeNote(); g.fly(near[0].c.id); return; }
      emptyGlobeClick({ lng, lat }, x, y, byEarth);
    }, 0);
  };
  /** A click on the Earth away from every place: the point's own map when `openPoint` opens it, else the note. */
  const emptyGlobeClick = (at: { lng: number; lat: number }, x: number, y: number, list: HomeCity[]) => {
    if (!o.openPoint) { showNote(x, y, list); return; }
    void Promise.resolve(o.openPoint(at)).catch(() => false).then((opened) => { if (opened) closeNote(); else showNote(x, y, list); });
  };

  // ---- the panel kept clear ----
  let anim = 0;
  const stop = () => { if (anim) cancelAnimationFrame(anim); anim = 0; };
  /** The turn (radians round the axis) that takes every place out from under the panel, the smaller way; 0 if none. */
  const needed = (): number => {
    const panel = leftPanel(canvas);
    if (!panel) return 0;
    const { w, h } = size();
    const edge = panel.right + 24;
    const under = (cam: THREE.Camera) => o.cities().some((c) => { const s = onScreen(c, cam, w, h); return !!s && s.x < edge && s.y > panel.top - 12 && s.y < panel.bottom + 12; });
    if (!under(camera)) return 0;
    const probe = camera.clone();
    for (let deg = 2; deg <= 150; deg += 2) {
      for (const sign of [1, -1]) {
        probe.position.copy(camera.position).applyAxisAngle(Y, sign * deg * DEG);
        probe.lookAt(0, 0, 0);
        probe.updateMatrixWorld();
        if (!under(probe)) return sign * deg * DEG;
      }
    }
    return 0;
  };
  const clearPanel = () => {
    if (flight.current) return;
    const turn = needed();
    if (!turn) return;
    const from = camera.position.clone();
    if (prefersReducedMotion()) { camera.position.copy(from.applyAxisAngle(Y, turn)); camera.lookAt(0, 0, 0); return; }
    const start = performance.now(), ms = 600;
    const step = (now: number) => {
      if (flight.current) { anim = 0; return; }
      const k = Math.min(1, (now - start) / ms), ease = 1 - (1 - k) ** 3;
      camera.position.copy(from).applyAxisAngle(Y, turn * ease);
      camera.lookAt(0, 0, 0);
      anim = k < 1 ? requestAnimationFrame(step) : 0;
    };
    stop();
    anim = requestAnimationFrame(step);
  };
  let held = false, wheelTimer = 0;
  const onPress = () => { held = true; stop(); };
  const onRelease = () => { if (!held) return; held = false; window.setTimeout(clearPanel, 60); };
  const onWheel = () => { stop(); window.clearTimeout(wheelTimer); wheelTimer = window.setTimeout(clearPanel, 300); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeNote(); };

  const box = canvas.parentElement?.parentElement ?? canvas;
  box.addEventListener("pointerdown", onDown);
  box.addEventListener("click", onClick);
  box.addEventListener("pointerdown", onPress);
  window.addEventListener("pointerup", onRelease);
  box.addEventListener("wheel", onWheel, { passive: true });
  window.addEventListener("keydown", onKey);
  return () => {
    stop();
    closeNote();
    window.clearTimeout(wheelTimer);
    box.removeEventListener("pointerdown", onDown);
    box.removeEventListener("click", onClick);
    box.removeEventListener("pointerdown", onPress);
    window.removeEventListener("pointerup", onRelease);
    box.removeEventListener("wheel", onWheel);
    window.removeEventListener("keydown", onKey);
  };
}
