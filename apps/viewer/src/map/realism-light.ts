// The realism themes' one light on a map (core/realism-light.ts, after slop-newyork, MIT): on every
// tick of the clock the real Sun's elevation mixes his four presets, and the result is written once into the map's
// shared uniforms (three/realism-light-glsl.ts), which every Three layer of the map reads: the Sun's colour and
// strength, the hemisphere and its warm ground, the sky's two colours, the windows' glow. The sky's palette of the same
// moment goes to MapLibre's sky, the water, the streets and the fog through map/atmosphere.ts skyFor. The layer that
// bakes the sky and draws the shadow cascades (three/realism-light-layer.ts) is added while the look is on.
// A theme without fx.realismLight keeps every layer's own light (uRl = 0).
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { envShare, realismLightAt, realismLightLook, windowGlow, type RealismLight } from '../core/realism-light';
import { sunLocal } from '../core/ink';
import { withRl } from './realism-light-uniforms';
import { sunAt, type Sun } from './atmosphere';
import { cloudLookAt } from './three-layers/real-weather-flags';
import { volumesOf } from './three-layers/volumes';
import { latest } from './three-layers/road-effects';

export const realismLightOf = new WeakMap<MLMap, import('../three/realism-light-layer').RealismLightLayer>();
/** The light last written on a map (null with the look off), for the layers that are dressed between two ticks. */
export const realismLightNow = new WeakMap<MLMap, RealismLight | null>();

/** The moment's light written into the map's shared uniforms and handed to the layers that keep numbers of their own
 *  (the volumes' Sun colour, canyon bounce and haze; the sky's bake and the cascades). Returns it (null = off). */
export function applyRealismLight(m: MLMap, place: Place, theme: Theme, sun: Sun, t?: string): RealismLight | null {
  const look = realismLightLook(theme);
  if (!look.enabled) {
    withRl(m, (u) => { u.uRl.value = 0; u.uRlGlow.value = 1; u.uRlCsmOn.value = 0; u.uRlEnvOn.value = 0; });
    if (realismLightNow.get(m)) { realismLightNow.set(m, null); volumesOf.get(m)?.setRealismLight(null, look); }
    return null;
  }
  const l = realismLightAt(sun.altitude, look);
  const d = sunLocal(sun.azimuth, sun.altitude), envMix = envShare(sun.altitude), glow = windowGlow(l), exposure = look.exposure;
  withRl(m, (u) => {
    // THREE.Color.set reads the hex as sRGB and keeps linear light: the sum is done in linear light (rlLight)
    u.uRl.value = 1;
    u.uRlSun.value.set(d[0], d[1], d[2]).normalize();
    u.uRlSunColor.value.set(l.sunColor).multiplyScalar(l.sunDirect / Math.PI);
    u.uRlHemiSky.value.set(l.hemiSky).multiplyScalar(l.hemiIntensity / Math.PI);
    u.uRlHemiGround.value.set(l.hemiGround).multiplyScalar(l.hemiIntensity / Math.PI);
    u.uRlEnvK.value = l.envIntensity;
    u.uRlEnvMix.value = envMix;
    u.uRlExposure.value = exposure;
    u.uRlTop.value.set(l.skyTop); u.uRlHorizon.value.set(l.skyHorizon);
    u.uRlGlow.value = glow;
  });
  realismLightNow.set(m, l);
  volumesOf.get(m)?.setRealismLight(l, look);
  // the cover of the hour's real weather, or the look's own neutral cover where the place has none (never rain)
  const cover = cloudLookAt(theme, place, t).coverage;
  realismLightOf.get(m)?.setMoment(l, sunLocal(sun.azimuth, sun.altitude), Number.isFinite(cover) ? cover : null, look);
  m.triggerRepaint();
  return l;
}

/** The light's own layer: on the map while the look is on (it bakes the sky and draws the cascades), off otherwise. */
export async function setRealismLight(m: MLMap, place: Place, theme: Theme, timeOf: () => string | undefined, before?: string) {
  const look = realismLightLook(theme), has = realismLightOf.get(m);
  if (!look.enabled) {
    if (has && m.getLayer('three:realism-light')) m.removeLayer('three:realism-light');
    realismLightOf.delete(m);
    applyRealismLight(m, place, theme, sunAt(place, timeOf()), timeOf());
    return;
  }
  if (!has) {
    const { RealismLightLayer } = await import('../three/realism-light-layer');
    if (realismLightOf.get(m) || !m.getStyle()) return;
    const layer = new RealismLightLayer(look);
    m.addLayer(layer, before);
    realismLightOf.set(m, layer);
  } else if (!m.getLayer('three:realism-light') && m.getStyle()) m.addLayer(has, before);
  const t = timeOf() ?? latest(m).time;
  applyRealismLight(m, place, theme, sunAt(place, t), t);
}
