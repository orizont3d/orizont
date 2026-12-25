// The light and the world round the city in one call from the Three chain
// (map/three-layers.ts): the buildings' shadows from the real Sun (map/sun-shadows.ts, fx.sunShadows) and the ground's
// natural tones (map/ground-tones.ts, fx.groundTones), the god rays (map/god-rays.ts, fx.godRays). The sky (fx.twilightSky 'full') and the tone curve (fx.grade.tone)
// are read where the sky and the grade already are (map/atmosphere.ts, core/grade.ts). Each off unless a step asks.
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { registerShadowCasters, setSunShadows } from './sun-shadows';
import { sunShadowsLook } from '../core/sun-shadows';
import { setGroundTones } from './ground-tones';
import { setGodRays } from './god-rays';
import { setRealismLight } from './realism-light';
import { setGroundImagery } from './ground-imagery';


export function setRealism(m: MLMap, place: Place, theme: { fx?: unknown }, timeOf: () => string | undefined, before?: string, buildings = true) {
  setGroundTones(m, theme);
  // The orthophoto on the ground (fx.groundImagery, off unless the look asks), over the ground's tones.
  setGroundImagery(m, place, theme);
  // The trees' crowns (every ez-trees layer on the map) cast too, when the look asks.
  registerShadowCasters(m, 'ez-trees', sunShadowsLook(theme).trees ? () => treeCasters(m) : null);
  // No buildings in 3D,
  // no shadows of them.
  setSunShadows(m, place, buildings ? theme : withoutShadows(theme), timeOf);
  // The realism themes' one light (fx.realismLight, map/realism-light.ts): its layer bakes the sky for the
  // reflections and the haze and draws the Sun's two shadow cascades; off, every layer keeps its own light.
  void setRealismLight(m, place, theme as Theme, timeOf, before);
  // An aerial height fog (fx.fogHeight.aerial) over everything 3D drawn before it (the trees, the
  // facades, the supertrees), so the far ones melt into the air too; a plain fog keeps its place (the night's, W4's).
  if (aerialFog(theme) && m.getLayer('three:height-fog')) m.moveLayer('three:height-fog', before);
  // The god rays (fx.godRays) last, under the labels: they read the frame drawn so far (the fog's glow included).
  return setGodRays(m, place, theme, timeOf, before);
}

/** The look with the buildings' cast shadows off (no buildings drawn). Pure. */
export const withoutShadows = (theme: { fx?: unknown }) => {
  const fx = (theme.fx ?? {}) as Record<string, unknown>;
  return { ...theme, fx: { ...fx, sunShadows: { ...((fx.sunShadows as object | undefined) ?? {}), enabled: false } } };
};

/** Does the look ask for the aerial height fog? (read from the theme's own fx, as the other realism looks are) */
export const aerialFog = (theme: { fx?: unknown }) => {
  const f = (theme.fx as Record<string, unknown> | undefined)?.fogHeight as { enabled?: boolean; aerial?: boolean } | undefined;
  return !!(f && f.enabled && f.aerial);
};

type RoundCasterList = { roundCasters?: () => { lng: number; lat: number; height: number; radius: number }[] };
/** The round casters of every custom layer that lists them (three/ez-trees-layer.ts roundCasters), read at redraw. */
export function treeCasters(m: MLMap) {
  const out: { lng: number; lat: number; height: number; radius: number }[] = [];
  // getLayersOrder, not getStyle: the style's serialisation leaves the custom layers out.
  for (const id of m.getLayersOrder?.() ?? []) {
    const layer = m.getLayer(id) as unknown as { type?: string; implementation?: RoundCasterList } | undefined;
    if (layer?.type !== 'custom') continue;
    const impl = layer.implementation;
    if (impl?.roundCasters) out.push(...impl.roundCasters());
  }
  return out;
}
