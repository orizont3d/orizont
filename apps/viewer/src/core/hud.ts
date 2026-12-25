// The frame's instruments: viewfinder corners and a small globe with the place on it, drawn into the exported
// frames (ui/draw-cards.ts) and, for the corners, over the map in photo mode. Off by default.

export const HUD = {
  viewfinder: false,
  /** Corner arm length, % of the frame's short side. */
  viewfinderSize: 5,
  /** Distance of the corners from the frame's edge, % of the short side. */
  viewfinderInset: 3,
  /** A small cross at the centre. */
  viewfinderCross: true,
  miniGlobe: false,
  /** The globe's diameter, % of the frame's height. */
  miniGlobeSize: 14,
  miniGlobePosition: 'top-right' as 'top-right' | 'top-left' | 'bottom-left',
  /** 'skin' = the start globe's painted skin (ui/mini-globe-draw.ts); 'map' = MapLibre's own globe with the
   *  country's outline and the place's dot, as the fly-out shows it (ui/globe-inset.ts). */
  miniGlobeSource: 'skin' as 'skin' | 'map',
  /** The tactical HUD over the live map: reticle, a column of the layer's real values, a telemetry band, corner
   *  brackets; decor only, the values stay in the inspector. */
  tactical: false,
  /** The picture under it: as drawn, thermal (an inferno ramp), night vision (green phosphor), or an old CRT. */
  tacticalMode: 'normal' as 'normal' | 'thermal' | 'nvg' | 'crt',
  /** Status labels stacked bottom-left: the active layer, the place, the view. */
  status: false,
};

/** The view as one short line: "3D · z16.2 · tilt 60° · 340°" (2D below 5° of tilt). */
export function viewLine(cam: { zoom?: number; pitch?: number; bearing?: number } | undefined): string {
  if (!cam) return '-';
  const pitch = Math.round(cam.pitch ?? 0), bearing = Math.round((((cam.bearing ?? 0) % 360) + 360) % 360);
  return `${pitch >= 5 ? '3D' : '2D'} · z${(cam.zoom ?? 0).toFixed(1)}${pitch >= 5 ? ` · ${pitch}°` : ''} · ${bearing}°`;
}
export type HudLook = typeof HUD;

/** The orthographic globe centred on lng0 / lat0: the lng / lat seen at (x, y) of the unit disc (x east, y north), or
 *  null outside it. */
export function orthoInverse(x: number, y: number, lng0: number, lat0: number): [number, number] | null {
  const rho = Math.hypot(x, y);
  if (rho > 1) return null;
  const rad = Math.PI / 180;
  const c = Math.asin(rho);
  const phi0 = lat0 * rad;
  const sinC = Math.sin(c), cosC = Math.cos(c);
  const lat = rho === 0 ? phi0 : Math.asin(cosC * Math.sin(phi0) + (y * sinC * Math.cos(phi0)) / rho);
  const lng = lng0 * rad + Math.atan2(x * sinC, rho * cosC * Math.cos(phi0) - y * sinC * Math.sin(phi0));
  let deg = lng / rad;
  deg = ((((deg + 180) % 360) + 360) % 360) - 180;
  return [deg, lat / rad];
}

const pad = (n: number, w: number) => String(Math.round(n)).padStart(w, '0');
const hemi = (v: number, pos: string, neg: string, w: number) => `${v < 0 ? neg : pos}${Math.abs(v).toFixed(4).padStart(w, '0')}`;

/** The telemetry band of the tactical HUD: the clock in UTC, the camera's centre, zoom, heading and tilt, in mono caps.
 *  `utc` is the clock's instant (null without a clock: the band says so instead of guessing the time). */
export function telemetry(utc: Date | null, cam: { lng: number; lat: number; zoom: number; bearing: number; pitch: number }): string {
  const time = utc ? `UTC ${utc.toISOString().slice(0, 10)} ${utc.toISOString().slice(11, 16)}` : 'UTC --';
  const hdg = ((cam.bearing % 360) + 360) % 360;
  return [time, `${hemi(cam.lat, 'N', 'S', 7)} ${hemi(cam.lng, 'E', 'W', 8)}`, `Z${cam.zoom.toFixed(1)}`, `HDG ${pad(hdg, 3)}`, `TILT ${pad(cam.pitch, 2)}`].join(' · ');
}

/** The mini-globe on a step of its own (`fx.miniGlobe.enabled`), not the whole clip:
 *  faded in and out over MINI_GLOBE_FADE s inside the step, so it is gone before the next one. */
export const MINI_GLOBE_FADE = 0.4;
type GlobeStep = { duration: number; fx?: unknown };
export const stepWantsGlobe = (st: GlobeStep | undefined) => !!(st?.fx as { miniGlobe?: { enabled?: boolean } } | undefined)?.miniGlobe?.enabled;
/** Whether any step of a story asks for it (the globe is then prepared with the clip). */
export const wantsMiniGlobe = (story: { steps: GlobeStep[] }) => story.steps.some(stepWantsGlobe);
/** Its opacity `u` s into step `i` (0 on a step that does not ask for it); without the fade, whole on its step. */
export function miniGlobeAlpha(steps: GlobeStep[], i: number, u: number, fade = true): number {
  const st = steps[i];
  if (!stepWantsGlobe(st)) return 0;
  if (!fade) return 1;
  return Math.max(0, Math.min(1, u / MINI_GLOBE_FADE, (st.duration - u) / MINI_GLOBE_FADE));
}
/** Its box on a frame: the top-left corner of the safe area, a seventh of the frame's short side across. */
export function miniGlobeBox(w: number, h: number, inset: { left: number; top: number }): { x: number; y: number; d: number } {
  return { x: inset.left * w, y: inset.top * h, d: 0.14 * Math.min(w, h) };
}
