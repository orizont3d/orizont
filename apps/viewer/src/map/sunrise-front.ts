// The sunrise front on a map (core/sunrise-front.ts, fx.sunriseFront): its layer under the day's data
// layers, and, at every move of the clock (map/style-layers.ts applyTime), the dawn on the same theme: the light on
// the walls blended from the night's to the Sun's, the dawn sky, the cast shadows fading in.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import { DAWN_LIGHT, dawnLight, dawnNight, dawnShare, dawnSky, frontState, hexMix, onSunriseClip, shadowFade, sunriseClip, sunriseFrontLook, sweepShare, type LightSpec, type SunriseFrontLook } from '../core/sunrise-front';
import { sunShadowsLook } from '../core/sun-shadows';
import type { Place, Theme } from '../core/types';
import { applyLight, atmosphereBlend, haze, skyFor, sunAt, type Sun } from './atmosphere';
import type { FrontDraw, SunriseFrontLayer } from './sunrise-front-layer';
import { SUN_SHADOWS_LAYER } from './sun-shadows';

export const SUNRISE_FRONT_LAYER = 'fx:sunrise-front';
const layers = new WeakMap<MLMap, SunriseFrontLayer>();
const live = new Set<MLMap>();

/** The light the app would set for this Sun (map/atmosphere.ts applyLight, its own code), read instead of set. */
export function lightFor(sun: Sun, theme?: Theme): LightSpec {
  let spec: LightSpec = { position: [1.15, 210, 55], intensity: 0.4, color: '#ffffff' };
  applyLight({ setLight: (l: LightSpec) => { spec = l; } } as unknown as MLMap, sun, theme);
  return spec;
}

/** The dawn at the clock `t` (after the app's own light and sky): nothing unless fx.sunriseFront is on. */
export function applyDawn(m: MLMap, place: Place, theme: Theme, t: string | undefined, sky = true) {
  const look = sunriseFrontLook(theme);
  if (!look.enabled) return;
  const sun = sunAt(place, t);
  // The light: the night's below -6 degrees, the app's own from 1.5 (the real Sun's direction), blended between.
  if (look.light && !fxOf(theme).light.neutral && sun.altitude > DAWN_LIGHT.from && sun.altitude < DAWN_LIGHT.real) {
    const night = lightFor({ ...sun, altitude: -10, day: 0, night: 1, golden: 0 }, theme);
    const low = lightFor({ ...sun, altitude: DAWN_LIGHT.real, day: 0, night: 0, golden: 1 }, theme);
    m.setLight({ anchor: 'map', ...dawnLight(sun.altitude, night, low) });
  }
  if (sky && (look.sky || look.solarpunk)) {
    // over the theme's own sky: none of it deep in the night (the night steps keep their sky), all from -5 degrees
    const k = dawnShare(sun.altitude);
    if (k > 0) {
      const p = dawnSky(sun.altitude, look.solarpunk), own = skyFor(theme, sun), fog = fxOf(theme).fog, g = p.golden * k;
      const blend = Number(theme.sky?.['atmosphere-blend'] ?? 0.8) * (1 - g);
      m.setSky({
        'sky-color': hexMix(own.sky, p.zenith, k), 'horizon-color': hexMix(own.horizon, p.horizon, k), 'fog-color': hexMix(own.fog, p.fog, k),
        'fog-ground-blend': haze.on ? 0.12 : fog.groundBlend,
        'horizon-fog-blend': haze.on ? 0.95 : fog.horizonBlend + (0.92 - fog.horizonBlend) * g,
        'sky-horizon-blend': fog.skyHorizonBlend + (0.95 - fog.skyHorizonBlend) * g,
        'atmosphere-blend': atmosphereBlend(blend) as never,
      });
    }
  }
  fadeShadows(m, look, theme, sun.altitude);
  if (m.getLayer(SUNRISE_FRONT_LAYER)) m.triggerRepaint();
}

/** How lit the city's lights are while the dawn dims them (fx.sunriseFront.dimLights); null = as the theme says. */
export function dawnLights(theme: { fx?: unknown }, altitude: number): number | null {
  const look = sunriseFrontLook(theme);
  return look.enabled && look.dimLights ? dawnNight(altitude) : null;
}

function fadeShadows(m: MLMap, look: SunriseFrontLook, theme: { fx?: unknown }, altitude: number) {
  const sh = sunShadowsLook(theme);
  if (!look.shadowFade || !sh.enabled || !m.getLayer(SUN_SHADOWS_LAYER)) return;
  m.setPaintProperty(SUN_SHADOWS_LAYER, 'raster-opacity', sh.opacity * shadowFade(altitude, sh.minAltitude));
}

/** Where the layer goes: under the look's `below` layer while the map has it, else under `before` (the labels). */
const anchorOf = (m: MLMap, look: SunriseFrontLook, before?: string) => (look.below && m.getLayer(look.below) ? look.below : before);

/** The layer while fx.sunriseFront is on (from the Three chain, map/three-layers.ts), placed again at every call: the
 *  modules' layers are added anew when a step changes them. */
export async function setSunriseFront(m: MLMap, place: Place, theme: Theme, timeOf: () => string | undefined, before?: string) {
  const look = sunriseFrontLook(theme);
  const has = layers.get(m);
  if (!look.enabled) {
    if (m.getLayer(SUNRISE_FRONT_LAYER)) m.removeLayer(SUNRISE_FRONT_LAYER);
    layers.delete(m); live.delete(m);
    return;
  }
  const still = prefersReducedMotion();
  const frame = (): FrontDraw | null => {
    // the sweep stands on a clock (a story's `t`, the time control): none, nothing to draw
    const clock = timeOf();
    if (!clock) return null;
    const share = sweepShare(clock, sunriseClip());
    const state = frontState(look, place, share.clock, { p: share.p, reduced: share.p === undefined && still });
    if (!state) return null;
    const c = look.anchor ?? m.getCenter().toArray() as [number, number];
    return { state, centre: [c[0], c[1]], dust: look.dust, rays: look.rays, still };
  };
  fadeShadows(m, look, theme, sunAt(place, timeOf()).altitude);
  if (has && m.getLayer(SUNRISE_FRONT_LAYER)) { has.setFrame(frame); m.moveLayer(SUNRISE_FRONT_LAYER, anchorOf(m, look, before)); return; }
  const { SunriseFrontLayer } = await import('./sunrise-front-layer');
  if (!m.getStyle() || m.getLayer(SUNRISE_FRONT_LAYER)) return;
  const layer = new SunriseFrontLayer(frame);
  m.addLayer(layer, anchorOf(m, look, before));
  layers.set(m, layer); live.add(m);
  // the clip's frame moved the sweep: the maps that draw it repaint
  onSunriseClip(() => { for (const x of live) if (x.getLayer(SUNRISE_FRONT_LAYER)) x.triggerRepaint(); else live.delete(x); });
}

/** The layer on a map, for the browser checks (its `position` and `drawn` probes). */
export const sunriseFrontOf = (m: MLMap) => layers.get(m);
