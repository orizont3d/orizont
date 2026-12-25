// A circle over the old sheet in which the city of today stands (the 3D buildings kept inside the circle alone, the
// sheet all round), its centre moving along a scripted path over the step on the clip's clock; in the app the
// pointer moves it (the arrow keys too), still at the path's middle under reduced motion. Pure here: the look, the
// centre at a moment, the listener the map registers.
import type { Story } from './stories';

export const PORTAL = {
  enabled: false,
  /** The circle's radius, metres. */
  radius: 350,
  /** The centre's path over the step, [lng, lat] points (one point = still). */
  path: [] as number[][],
  /** Seconds the centre takes along the path, after `delay`. */
  seconds: 5,
  delay: 0.3,
  /** The ring's width (px) and opacity (0 = none). */
  ring: 2,
  ringOpacity: 0.9,
  /** Inside the circle today's 2D footprints, or today's 3D buildings. */
  mode: 'footprints' as 'footprints' | 'buildings',
  /** After the path, the circle grows to `grow` metres over `growSeconds` (0 = stays): today fills the frame. */
  grow: 0,
  growSeconds: 0,
  /** Seconds the circle rests on each point of the path (0 = it
   *  glides through them); the moves between share `seconds`. */
  dwell: 0,
};
export type PortalLook = typeof PORTAL;
export interface PortalAt { lng: number; lat: number; radius: number }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The centre `u` seconds into a step with `look` (the path eased from its first point to its last; still = the first). */
/** The circle's radius at `u` seconds into the step: the look's, then grown to `grow` after the path (eased). */
export function portalRadius(look: PortalLook, u: number): number {
  if (!(look.grow > 0) || !(look.growSeconds > 0)) return look.radius;
  return look.radius + (look.grow - look.radius) * smooth((u - look.delay - look.seconds) / look.growSeconds);
}

export function portalCentre(look: PortalLook, u: number, still = false): PortalAt | null {
  const p = look.path;
  if (!look.enabled || !p.length) return null;
  // With stops: rest `dwell` on each point, then move to the next over seconds / segments (eased); rest on the last.
  if (look.dwell > 0 && p.length > 1 && !still) {
    const segs = p.length - 1, mv = look.seconds / segs;
    let t = u - look.delay;
    for (let i = 0; i < segs; i++) {
      if (t < look.dwell) return { lng: p[i][0], lat: p[i][1], radius: look.radius };
      t -= look.dwell;
      if (t < mv) { const k = smooth(t / mv); return { lng: p[i][0] + (p[i + 1][0] - p[i][0]) * k, lat: p[i][1] + (p[i + 1][1] - p[i][1]) * k, radius: look.radius }; }
      t -= mv;
    }
    return { lng: p[segs][0], lat: p[segs][1], radius: look.radius };
  }
  if (p.length === 1 || still) { const [lng, lat] = p[still ? Math.floor((p.length - 1) / 2) : 0]; return { lng, lat, radius: still ? look.radius : portalRadius(look, u) }; }
  const k = look.seconds > 0 ? smooth((u - look.delay) / look.seconds) : 1, segs = p.length - 1, f = k * segs, i = Math.min(segs - 1, Math.floor(f)), t = f - i;
  return { lng: p[i][0] + (p[i + 1][0] - p[i][0]) * t, lat: p[i][1] + (p[i + 1][1] - p[i][1]) * t, radius: portalRadius(look, u) };
}

/** The portal at `t` seconds into the clip, null on a step without one. */
export function portalAt(s: Pick<Story, 'steps'>, t: number, still = false): PortalAt | null {
  let start = 0;
  for (const st of s.steps) {
    const last = st === s.steps[s.steps.length - 1];
    if (t < start + st.duration || last) {
      const fx = (st.fx as { portal?: Partial<PortalLook> } | undefined)?.portal;
      return fx?.enabled ? portalCentre({ ...PORTAL, ...fx }, t - start, still) : null;
    }
    start += st.duration;
  }
  return null;
}

let current: PortalAt | null | undefined; // undefined: no clip is driving it (the app's pointer may)
let listener: ((p: PortalAt | null | undefined) => void) | null = null;
export function setPortalClip(p: PortalAt | null | undefined) { if (p === current || (p && current && p.lng === current.lng && p.lat === current.lat && p.radius === current.radius)) return; current = p; listener?.(p); }
export const portalClipNow = () => current;
export function onPortal(fn: ((p: PortalAt | null | undefined) => void) | null) { listener = fn; if (fn) fn(current); }
