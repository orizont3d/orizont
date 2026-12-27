// "Click anywhere" (flag `loc`, loaded only with it): a click on the start globe, anywhere but on a city,
// picks the point under it; with the keyboard, the globe takes the focus (Tab), the arrow keys turn it (start-view.ts),
// a crosshair marks the point facing the camera and Enter picks it. The pick starts the globe's own flight to the point
// (start-view.ts: none under reduced motion), whose landing hands over to the page with the id `loc:<lat>,<lng>`.
// A city's own click (engine.ts) wins: this one waits a tick and leaves a flight already asked for.
import * as THREE from "three";
import type { Flight } from "./start-view";
import { vector3ToLatLng } from "./utils/coordinates";
import type { Lang } from "@orizont3d/viewer/core/types";

/** The id a picked point lands with (app/HomeScreen.tsx reads it back with `pointOfFlight`). */
export const flightOfPoint = (lat: number, lng: number): Flight => ({ id: `loc:${lat.toFixed(6)},${lng.toFixed(6)}`, lat, lng });

/** Starts the globe's flight to a point, unless a flight is already asked for (a place's own click wins). True when it
 *  started: the landing hands over to the page with the id `loc:<lat>,<lng>`. */
export function askPoint(flight: { current: Flight | null }, lat: number, lng: number): boolean {
  if (flight.current || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  flight.current = flightOfPoint(lat, lng);
  return true;
}

const T: Record<Lang, { globe: string }> = {
  en: { globe: "Globe. Arrow keys turn it, plus and minus zoom, Enter opens the map of the point under the crosshair." },
  ro: { globe: "Globul. Săgețile îl rotesc, plus și minus apropie sau depărtează, Enter deschide harta punctului de sub țintă." },
};

/** Further than this (px) between press and release, it was a drag, not a click. */
const DRAG_PX = 6;
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _hit = new THREE.Vector3();
const _origin = new THREE.Vector3();
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1);

/** What the point pick needs of the running globe (engine.ts). */
export interface PickHost {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  flight: { current: Flight | null };
  /** Adds a step to every frame; returns its removal. */
  addFrame(step: () => void): () => void;
}

/** Turns the point pick on; returns what turns it off (listeners, attributes, the crosshair). `click` false: the
 *  pointer's click is answered by globe-click.ts (a place's dot first, then the point through `askPoint`), this keeps
 *  the keyboard and the crosshair. */
export function attachPointPick({ camera, canvas, flight, addFrame }: PickHost, lang: Lang, opts: { click?: boolean } = {}): () => void {
  const withClick = opts.click !== false;
  const host = canvas.parentElement;
  let focused = false;
  const mark = document.createElement("div");
  mark.className = "sg-crosshair";
  mark.setAttribute("aria-hidden", "true");
  // Styled here (no rule in the first screen's stylesheet): a ring and a cross, white over a dark edge (3:1 on any ground).
  Object.assign(mark.style, { position: "absolute", width: "28px", height: "28px", margin: "-14px 0 0 -14px", borderRadius: "50%", pointerEvents: "none", display: "none", zIndex: "16",
    border: "2px solid #fff", boxShadow: "0 0 0 2px rgba(0,0,0,.75), inset 0 0 0 2px rgba(0,0,0,.75)",
    background: "linear-gradient(#fff,#fff) center/2px 12px no-repeat, linear-gradient(#fff,#fff) center/12px 2px no-repeat" });
  host?.appendChild(mark);
  const before = { tab: canvas.getAttribute("tabindex"), role: canvas.getAttribute("role"), label: canvas.getAttribute("aria-label") };
  canvas.setAttribute("tabindex", "0");
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", T[lang].globe);
  canvas.dataset.globeKeys = "1";
  const ask = (lat: number, lng: number) => { askPoint(flight, lat, lng); };
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const onClick = (e: MouseEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_PX) return;
    const r = canvas.getBoundingClientRect();
    _ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    _ray.setFromCamera(_ndc, camera);
    if (!_ray.ray.intersectSphere(SPHERE, _hit)) return;          // the sky beside the Earth
    const { lat, lng } = vector3ToLatLng(_hit.x, _hit.y, _hit.z);
    window.setTimeout(() => ask(lat, lng), 0);                     // after a city's own click, which wins
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const { lat, lng } = vector3ToLatLng(camera.position.x, camera.position.y, camera.position.z);
    ask(lat, lng);
  };
  // Shown when the focus came from the keyboard (a click that focuses the globe needs no crosshair).
  const onFocus = () => { if (!canvas.matches(":focus-visible")) return; focused = true; mark.style.display = "block"; };
  const onBlur = () => { focused = false; mark.style.display = "none"; };
  if (withClick) { canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("click", onClick); }
  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("focus", onFocus);
  canvas.addEventListener("blur", onBlur);
  // The crosshair sits on the globe's centre on screen (the view offset of free-space-view.ts moves it off the middle).
  const removeFrame = addFrame(() => {
    if (!focused) return;
    _origin.set(0, 0, 0).project(camera);
    const r = canvas.getBoundingClientRect();
    mark.style.left = `${((_origin.x + 1) / 2) * r.width}px`;
    mark.style.top = `${((1 - _origin.y) / 2) * r.height}px`;
  });
  return () => {
    removeFrame();
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("click", onClick);
    canvas.removeEventListener("keydown", onKey);
    canvas.removeEventListener("focus", onFocus);
    canvas.removeEventListener("blur", onBlur);
    delete canvas.dataset.globeKeys;
    if (before.tab === null) canvas.removeAttribute("tabindex"); else canvas.setAttribute("tabindex", before.tab);
    if (before.role === null) canvas.removeAttribute("role"); else canvas.setAttribute("role", before.role);
    if (before.label === null) canvas.removeAttribute("aria-label"); else canvas.setAttribute("aria-label", before.label);
    mark.remove();
  };
}
