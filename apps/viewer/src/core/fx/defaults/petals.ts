/** `mode` fall = the first petals (core/leaves.ts: true to size, around the module's rendered points); drift = petals
 *  as symbols for a light map (core/petal-drift.ts): a pixel floor, one flat color with an ink edge, born only at the
 *  observed flowering trees of `source`, carried along the wind (the hour's, else the dominant sector of
 *  data/<place>/wind-flow-<windWindow>.json). The keys after `mode` are read by drift only. */
export const petals = () => ({
  enabled: false, perTree: 6, max: 2500, size: 0.7,
  mode: 'fall' as 'fall' | 'drift',
  /** '' = the flowers' data color of the theme (theme.layers.data.flowers.fill), else #CC79A7. */
  color: '',
  /** The edge: '' = the theme's ink when the fill is under 3:1 against the map's paper, none otherwise; 'none' = never. */
  outline: '',
  /** A petal is never smaller than this many pixels (0 = true size only). */
  minPx: 5,
  /** The place's source with the flowering trees (its points with family flowers, how observed) and the wind's window. */
  source: 'smells', windWindow: 'flowers',
  /** The fall (core/petal-drift.ts PETAL_DRIFT) and when it starts: `after` seconds into the step, `startAt` the
   *  story second the step starts at (the export's clock). */
  height: 9, life: 3.2, rest: 2.4, drift: 3, sway: 1.2, spread: 2.6, after: 0, startAt: 0,
});
