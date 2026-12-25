// The haze toward the sun on the map (core/aerial-sun.ts): MapLibre's fog and horizon colours turned warm in the
// camera's bearing toward the sun and cool away from it, recomputed when the bearing moves (more than a degree), and the
// same sun for the Three layers' aerial perspective. Only colours of the sky are set (setSky): no source or layer is
// added or rebuilt, so a step changes state, never the style. Off (fx.aerial.sun 0): the sky is the one applySky set.
import type { Map as MLMap } from 'maplibre-gl';
import { SUNWARD, skyViewCos, sunwardColor, sunwardUniforms, sunwardWeights, warmHaze, type SunwardLook, type SunwardUniformValues } from '../core/aerial-sun';
import { deferSky } from './fly-out-look';

type Sky = { 'fog-color'?: unknown; 'horizon-color'?: unknown; [k: string]: unknown };
interface Held { fog: string; horizon: string; warm: string; cool: string; sun: { azimuth: number; altitude: number }; look: SunwardLook; bearing: number; onMove: () => void }
const held = new WeakMap<MLMap, Held>();

/** The look's sunward part with its defaults (a theme may set only `sun`). */
export const sunwardLook = (aerial: Partial<SunwardLook> | undefined): SunwardLook => ({ ...SUNWARD, ...(aerial ?? {}) });

/** The sky's fog and horizon for a bearing: the horizon takes half the warm lobe (the sky behind the haze). Pure. */
export function sunwardSky(h: Pick<Held, 'fog' | 'horizon' | 'warm' | 'cool' | 'sun' | 'look'>, bearing: number): { fog: string; horizon: string } {
  const w = sunwardWeights(skyViewCos(bearing, h.sun.azimuth, h.sun.altitude), h.sun.altitude, h.look);
  return { fog: sunwardColor(h.fog, h.warm, h.cool, w), horizon: sunwardColor(h.horizon, h.warm, h.cool, { warm: w.warm * 0.5, cool: w.cool * 0.5 }) };
}

/** Called by applySky with the sky it is about to set: the colours for this bearing, and the listener that follows the
 *  bearing installed (or removed when the look is off). Returns the sky to set. */
export function withSunward(m: MLMap, sky: Sky, aerial: Partial<SunwardLook> | undefined, sun: { azimuth: number; altitude: number }, sunColour: string): Sky {
  const look = sunwardLook(aerial);
  const was = held.get(m);
  if (!(look.sun > 0) || typeof sky['fog-color'] !== 'string' || typeof sky['horizon-color'] !== 'string') {
    if (was) { m.off('move', was.onMove); held.delete(m); }
    return sky;
  }
  const bearing = m.getBearing();
  const h: Held = { fog: sky['fog-color'], horizon: sky['horizon-color'], warm: warmHaze(look, sunColour), cool: look.sunCoolColor, sun, look, bearing, onMove: was?.onMove ?? (() => follow(m)) };
  if (!was) m.on('move', h.onMove);
  held.set(m, h);
  const c = sunwardSky(h, bearing);
  return { ...sky, 'fog-color': c.fog, 'horizon-color': c.horizon };
}

function follow(m: MLMap) {
  const h = held.get(m);
  if (!h) return;
  const b = m.getBearing();
  if (Math.abs(((b - h.bearing + 540) % 360) - 180) < 1) return;
  h.bearing = b;
  const c = sunwardSky(h, b);
  const sky = { ...(m.getSky() ?? {}), 'fog-color': c.fog, 'horizon-color': c.horizon };
  if (!deferSky(m, sky)) m.setSky(sky);
}

/** The Three layers' share: their uniforms for this sun at the map's quality level (null when the look is off). */
export function sunwardFor(aerial: Partial<SunwardLook> | undefined, sun: { azimuth: number; altitude: number }, sunColour: string, level: number): SunwardUniformValues | null {
  const look = sunwardLook(aerial);
  return look.sun > 0 ? sunwardUniforms(look, sun, sunColour, level) : null;
}
