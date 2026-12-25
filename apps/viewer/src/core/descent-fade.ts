// The descent from the globe to the city: the atmosphere, the stars and the globe's halo fade with the
// zoom instead of switching. Reference values: Mapbox GL's globe fades its atmosphere and stars between about z5 and
// z6, MapLibre's between z5 and z7; map/atmosphere.ts already blends MapLibre's own atmosphere over zoom 4.5 to 7, so
// these windows are chosen to agree with it: atmosphere 4.5-7, the halo 4-6.5 (it leaves a little before), the stars
// 3.5-6 (the sky empties first, the horizon haze last). A smoothstep over each window. Pure; own numbers, stated here,
// to be tuned by eye on the GPU. The low camera on the horizon (Hawkes) and the globe / Mercator cross-over
// (Agafonkin) are the map engine's and not touched here.
export interface Windows { atmosphere: [number, number]; halo: [number, number]; stars: [number, number] }
export const WINDOWS: Windows = { atmosphere: [4.5, 7], halo: [4, 6.5], stars: [3.5, 6] };

const smooth = (z: number, [a, b]: [number, number]) => { const t = Math.max(0, Math.min(1, (z - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much of each is left at this zoom, 0..1 (1 at the globe, 0 at the city). */
export function descentFade(zoom: number, w: Windows = WINDOWS): { atmosphere: number; halo: number; stars: number } {
  return { atmosphere: 1 - smooth(zoom, w.atmosphere), halo: 1 - smooth(zoom, w.halo), stars: 1 - smooth(zoom, w.stars) };
}

/** A MapLibre interpolate expression of the same fade over ['zoom'], 1 -> 0, for a paint property (five stops per
 *  window sample the smoothstep closely enough; the expression is monotonic). */
export function fadeExpression(window: [number, number]): unknown[] {
  const [a, b] = window, stops: number[] = [];
  for (let i = 0; i <= 4; i++) { const t = i / 4; stops.push(a + (b - a) * t, 1 - t * t * (3 - 2 * t)); }
  return ['interpolate', ['linear'], ['zoom'], ...stops];
}

// On a clip that asks (`clip.descent`), the star sky behind the map's globe and a thin atmosphere on its limb leave
// by the zoom while the globe still has an edge in the frame, instead of the cut at the opening's bare zoom
// (core/globe-opening.ts OPENING.bareBelow, 4): the stars 2.2 to 3.6 (the sky empties first), the atmosphere 2.8 to
// 4 (the haze last, and 0 where the map's own sky takes over, which starts its atmosphere at 0 as well:
// map/atmosphere.ts atmosphereBlend, 0 until zoom 4.5). A function of the zoom alone: nothing here runs on a clock,
// so a frame is the same however it is reached, and reduced motion (stills of each view) shows each view's own
// share.
export interface DescentLook { /** Zooms between which the star sky leaves. */ stars: [number, number]; /** Zooms between which the limb's atmosphere leaves. */ atmosphere: [number, number]; /** The atmosphere's strength on the far globe (MapLibre's `atmosphere-blend`, 0..1); thin. */ blend: number }
export const DESCENT: DescentLook = { stars: [2.2, 3.6], atmosphere: [2.8, 4], blend: 0.3 };
/** The colour of space under the stars (the end card's, ui: the opening's backdrop). */
export const SPACE_RGB = '3, 6, 12';

const pair = (v: unknown, d: [number, number]): [number, number] => (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x)) && v[1] > v[0] ? [v[0], v[1]] : d);
/** The descent a story asks for (`clip.descent`: true for the look above, or its own windows and strength); null: none. */
export function descentOf(story: { clip?: { descent?: boolean | Partial<DescentLook> } }): DescentLook | null {
  const d = story.clip?.descent;
  if (!d) return null;
  if (d === true) return DESCENT;
  const blend = typeof d.blend === 'number' && Number.isFinite(d.blend) ? Math.min(1, Math.max(0, d.blend)) : DESCENT.blend;
  return { stars: pair(d.stars, DESCENT.stars), atmosphere: pair(d.atmosphere, DESCENT.atmosphere), blend };
}

/** At this zoom: the stars' share (1 on the far globe, 0 near), the atmosphere's blend (rounded to a hundredth, so the
 *  sky is set again only when it changes) and the veil of space over the stars, a CSS / canvas colour. */
export function descentAt(zoom: number, look: DescentLook): { stars: number; atmosphere: number; veil: string } {
  const z = Number.isFinite(zoom) ? zoom : 0;
  const stars = 1 - smooth(z, look.stars), atmosphere = Math.round(look.blend * (1 - smooth(z, look.atmosphere)) * 100) / 100;
  return { stars, atmosphere, veil: `rgba(${SPACE_RGB}, ${(1 - stars).toFixed(3)})` };
}
