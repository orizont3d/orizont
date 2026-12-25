// A lens flare on the map's real Sun, drawn as 2D sprites in the clip's
// overlay (no shader): where the Sun stands on the frame for the camera of the moment (MapLibre's 36.87 degree vertical
// field of view, pitch from straight down), and only while it is in the frame and up. Pure: the camera, the frame and
// the Sun's altitude / azimuth in, the screen point and the ghosts out.
import { MAP_FOV } from './camera-presets';

export const LENS_FLARE = {
  enabled: false,
  /** Strength of the whole flare, 0..1 (low: a hint of glass, not a light show). */
  strength: 0.55,
  /** The glow round the Sun, as a share of the frame's height. */
  glow: 0.16,
  /** A discreet disc of the Sun at its real place (0 = none, 1 = the disc and its halo). */
  disc: 0,
};
export type LensFlareLook = typeof LENS_FLARE;

const rad = (d: number) => (d * Math.PI) / 180;

/** Where a direction (altitude, azimuth, degrees) falls on a w x h frame for a camera of `bearing` and `pitch`
 *  (degrees, 0 = straight down): the pinhole projection on MapLibre's vertical field of view; null behind the camera. */
export function sunOnScreen(bearing: number, pitch: number, w: number, h: number, altitude: number, azimuth: number, fov = MAP_FOV): { x: number; y: number } | null {
  // The camera's axis: azimuth = bearing, elevation = pitch - 90 (straight down at 0).
  const ce = rad(pitch - 90), ca = rad(bearing), se = rad(altitude), sa = rad(azimuth);
  const dir = (e: number, a: number) => [Math.cos(e) * Math.sin(a), Math.cos(e) * Math.cos(a), Math.sin(e)];
  const f = dir(ce, ca), s = dir(se, sa);
  // Right (horizontal, perpendicular to the axis) and up.
  const r = [Math.cos(ca), -Math.sin(ca), 0];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const z = dot(s, f);
  if (z <= 0.01) return null;
  const k = h / 2 / Math.tan(fov / 2);
  return { x: w / 2 + (k * dot(s, r)) / z, y: h / 2 - (k * dot(s, u)) / z };
}

/** The flare at a Sun on screen: its glow (radius, alpha) and the ghosts along the line through the frame's centre
 *  (position as a share of that line, radius, alpha); nothing when the Sun is down or off the frame. The flare fades in
 *  over the Sun's first two degrees and as it nears the frame's edge. */
export function flareOf(sun: { x: number; y: number } | null, altitude: number, w: number, h: number, look: LensFlareLook) {
  if (!look.enabled || !sun || altitude <= 0) return null;
  if (sun.x < 0 || sun.x > w || sun.y < 0 || sun.y > h) return null;
  const edge = Math.min(sun.x, w - sun.x, sun.y, h - sun.y) / (0.08 * h);
  const k = look.strength * Math.min(1, altitude / 2) * Math.min(1, edge);
  if (k <= 0) return null;
  const ghosts = [
    { at: 0.45, r: 0.035, a: 0.18 }, { at: 0.8, r: 0.02, a: 0.22 }, { at: 1.25, r: 0.06, a: 0.12 }, { at: 1.6, r: 0.03, a: 0.16 },
  ].map((gh) => ({ x: sun.x + (w / 2 - sun.x) * gh.at, y: sun.y + (h / 2 - sun.y) * gh.at, r: gh.r * h, a: gh.a * k }));
  return { x: sun.x, y: sun.y, glow: look.glow * h, glowAlpha: 0.5 * k, ghosts };
}

/** The Sun as seen near the horizon. This suncalc's altitude already includes the refraction
 *  (0.31 degrees at the official sunset, 16:55 in Cluj-Napoca), so it is drawn as it is. */
export const apparentAltitude = (alt: number) => alt;
/** Whether the disc shows: until its upper edge sets (the centre half a disc, about 0.27 degrees, under the horizon). */
export const discShows = (alt: number) => alt > -0.35;
