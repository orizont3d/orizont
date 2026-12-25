// The flight from the start globe to a city, in three parts: the start globe turns the
// city to the front and comes closer; a cross-fade from the globe to the map, already on the same view; the map
// flies on down to the city, on the "noapte" theme. A click or Esc during the first two parts skips to the map.
// Under reduced motion: no animation, straight to the city. The one place to tune the durations, seconds.
export const HOME_TRANSITION = { globeS: 1.4, fadeS: 0.9, mapS: 2.5 };
/** The most the start globe's last frame waits, opaque, for the map to draw the same view (its style and
 *  tiles in) before the cross-fade (core/handoff.ts). */
export const HANDOFF = { readyMaxS: 3 } as const;
