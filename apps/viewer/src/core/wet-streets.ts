// The streets drawn wet, as an atmosphere, not the weather (the clock's real weather may be dry: the label says
// "illustrative"). The traffic ribbons (three/roads.ts, ROAD_FRAG) add, beside each car's light, its reflection
// stretched towards the viewer: on wet asphalt a light's reflection is a long streak down the screen (a rough mirror
// at a grazing angle), longer the lower the camera. After slop-newyork's wet asphalt and the "Wet surfaces" note of
// threejs- conference (MIT); without a reflection pass: the streak is the same light function sampled a few metres
// further along the screen's vertical, inside the ribbon's own shader. Pure numbers here; tested.

export const WET_STREETS = {
  enabled: false,
  /** The streaks' strength at a grazing view, 0..1.5. */
  gain: 0.7,
  /** How far behind the light the streak reaches, metres on the ground (the taps spread over it). */
  length: 26,
  /** The street lamps' reflections too (their places follow lampPoints, the same model as the lamps). */
  lamps: true,
  /** A faint sheen of the city's sky glow on the asphalt at a grazing view ('' = none) and its strength. */
  sheen: '',
  sheenGain: 0.06,
};
export type WetStreetsLook = typeof WET_STREETS;

/** Taps along the streak (shader and twin): 6 samples. */
export const WET_TAPS = 6;

/** The weight of tap i (0..WET_TAPS-1): nearer taps brighter (a reflection fades as it stretches). Sum ~ 1.6. */
export const wetTapWeight = (i: number) => Math.exp(-i * 0.45) * 0.55;

/** The streak's strength at a grazing measure g (0 from above, ~1 at a low camera): a quarter from above, all of it
 *  at a grazing view, as the water's Fresnel rises towards the horizon (softened: a pure Schlick F0 0.02 would leave
 *  nothing at the clip's 60-80 degree pitches). The shader's twin. */
export const wetStrength = (g: number, wet: number) => wet * (0.25 + 0.75 * Math.min(1, Math.max(0, g)) ** 2);

/** How grazing the view is from the screen's metres per pixel: `alongUp` metres moving one pixel up the screen,
 *  `alongRight` one pixel right. A view from above gives ~1 (0 out); a low camera stretches the ground up the screen
 *  (ratio >> 1) and gives near 1. The shader's twin: cosView ~ 1 / ratio. */
export function grazing(alongUp: number, alongRight: number): number {
  const ratio = Math.max(1, alongUp / Math.max(1e-6, alongRight));
  return 1 - 1 / ratio;
}

/** The uniforms' values for a look and the night (0 = day: nothing drawn). */
export function wetUniforms(w: WetStreetsLook, night: number): { wet: number; length: number; lamps: number; sheen: number } {
  const on = w.enabled ? Math.min(1, Math.max(0, night)) : 0;
  return { wet: on * Math.min(1.5, Math.max(0, w.gain)), length: Math.max(2, w.length), lamps: w.lamps ? 1 : 0, sheen: w.sheen ? on * Math.max(0, w.sheenGain) : 0 };
}
