
/** The paper: the map's ground, the hatch's ground, the sky's fog. */
export const TASTE_PAPER = '#F7F3EC';
/** The base map's quiet fills: water and parks that say nothing, the buildings one neutral (hidden under the prisms). */
export const TASTE_WATER = '#E2E7E8', TASTE_PARK = '#ECE9DC', TASTE_BUILDING = '#E4DED3';
/** Restaurants and fast food per cell, at the stops (the last one and over: the darkest). */
export const TASTE_RAMP = ['#E9C784', '#D98A3D', '#B4432F', '#6E1E3F'] as const;
export const TASTE_STOPS = [0, 4, 10, 20] as const;
export const TASTE_KRAFT = '#E8DCC4', TASTE_CARD = '#FBF6EA', TASTE_RULE = '#D9CDB6';
/** The leaves of the cabbage, the density's four classes, from the outer leaf to the core. A sequential green, pale to
 *  dark: its lightness falls at every step for normal vision and the three color vision deficiencies, and two neighbors
 *  stay 0.04 or more apart in Oklab (core/taste-palette.test.ts). Defined ONCE: the map (fx.tasteRelief.ramp on the
 *  story's steps) and the step's key read these. The outer leaf is pale on the paper, so every leaf is outlined in the
 *  ink. Green here is a data class of this map only; the base map has no green. */
export const TASTE_CABBAGE = ['#E3EBC2', '#B4CC84', '#6C9F58', '#2C6440'] as const;
/** The places on the plate as spices, one color per KIND of place (a nominal palette, no order): restaurants paprika,
 *  cafes cinnamon, bakeries flour, fast food mustard, every other kind pepper. Any two stay 0.08 or more apart in Oklab
 *  for normal vision and the three color vision deficiencies (core/spices.test.ts). No fill holds 3:1 on all five
 *  grounds (the cream plate and the four leaves), so every bead wears a casing: a ring in the ink (3:1 or more on the
 *  plate and the three paler leaves) and around it a hairline in the plate's cream (6.5:1 on the darkest leaf). Never a
 *  class of density: the leaves are green, the spices are not. */
export const TASTE_SPICES = { restaurant: '#B3261E', cafe: '#B07A4A', bakery: '#E8D9B4', fast_food: '#E0A81C', other: '#2A2623' } as const;
/** The toothpick's wood and the shade on its far side; the flag's paper is TASTE_CARD, its text TASTE_INK. No state color. */
export const TASTE_TOOTHPICK = '#D9B98A', TASTE_TOOTHPICK_SHADE = '#A8845A';
/** The neutral ink: the cells' ground outline and the market's hatch. */
export const TASTE_INK = '#2B3A42';
/** The ground outline's opacity and width (px): at 0.6 the edge is 3.44:1 on the paper (3:1 at least). */
export const TASTE_OUTLINE_OPACITY = 0.6, TASTE_OUTLINE_WIDTH = 0.75;
/** Step 4b: the other 90 % of the cells, OPAQUE (the video kit's rule 0), the buildings' neutral. */
export const TASTE_REST = TASTE_BUILDING;
/** The height's swatch (cafes): a neutral, the height has no color of its own. */
export const TASTE_HEIGHT_SWATCH = '#B8B2A7';
/** The one accent shared by the map and the charts: the lit cells' darkest class and the highlighted bar. */
export const TASTE_ACCENT = TASTE_RAMP[3];
/** The bread (step 2): the ramp's paprika, on the map's points and on the chart's bars (5.02:1 on the paper). */
export const TASTE_BREAD = TASTE_RAMP[2];
/** The walk (step 3): its own cool ramp, so minutes never read as restaurants. */
export const TASTE_WALK = ['#DCE5E8', '#9DB4BC', '#5B7F8C', '#2E5266'] as const;
/** The walk chart's bars outlined in the ink: the palest band keeps 3:1 on the card through its edge. */
export const TASTE_WALK_STROKE = TASTE_INK;
export const TASTE_DISTRICT_LABEL = '#6B635A';
/** The string's red of the "bistro menu" page: the cartouche and the page head ONLY, never on the map (it sits in the
 *  ramp's own family, so on the map it would read as a class of restaurants). */
export const TASTE_STRING = '#A8321F';
/** The light on the prisms: neutral white, low, no glow. */
export const TASTE_LIGHT_INTENSITY = 0.35;

/** The prisms' color: restaurants and fast food per cell on the ramp, interpolated between the stops (MapLibre). */
export function tasteColorExpr(ramp: readonly string[] = TASTE_RAMP, stops: readonly number[] = TASTE_STOPS): unknown[] {
  const n = Math.min(ramp.length, stops.length);
  return ['interpolate', ['linear'], ['coalesce', ['get', 'restaurant'], 0], ...Array.from({ length: n }, (_, i) => [stops[i], ramp[i]]).flat()];
}
