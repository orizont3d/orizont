// The GHSL hectares rising epoch by epoch. The look's defaults only, the small part the entry needs (fx
// tokens); the timing lives in hectare-rise.ts and loads with the layer and the clip.

export const HECTARE_RISE = {
  enabled: false,
  /** Seconds the run through the epochs takes, from `at` seconds into the step; 0 = every cell shown stands (the
   *  final state, the static map in 3D). */
  seconds: 0,
  at: 0,
  /** The epochs at or before this one already stand at the step's first frame (0 = none: the run starts empty). */
  from: 0,
  /** The epochs after this one are not shown (0 = all), as the step's `epoch` cuts the flat cells. */
  upTo: 0,
  /** Seconds a cell takes to rise (an ease-out), and the most it may start after its epoch (fixed by its id). */
  rise: 0.6,
  jitter: 0.15,
  /** How much an epoch's time follows its built hectares: 0 every epoch the same, 1 in proportion. */
  pace: 0.6,
  /** The columns' height, m; `byAge` > 0 makes the older cells taller (the newest at 1 - byAge of it), 0 all the same. */
  height: 220,
  byAge: 0,
  opacity: 0.95,
  /** How much brighter a rising column's top is until it settles. */
  glow: 0.35,
  /** [from, to] seconds into the step in which only the standing epochs (at
   *  or before `from`) are shown, a cut and a cut back on the same camera; [] none. The columns keep their GPU clock,
   *  so nothing reloads. */
  cut: [] as number[],
  /** The columns' height factor in this step, 1 standing,
   *  0 flat plates on the ground; with `sink` > 0 they go down from 1 to 0 over `sink` seconds ending at the step's
   *  `sinkEnd` seconds (eased). */
  lift: 1,
  /** Seconds a risen column takes to sink back to a flat plate (the pulse); 0 = it stays. */
  down: 0,
  /** Seconds a risen column holds before it sinks. */
  hold: 0,
  focusAfter: 0,
  /** The growth's palette (modules/crestere RAMPS): 'a' and 'b' muted, 'vivid'. */
  ramp: 'a',
  /** Where a pulse comes down, 'floor' (default) or 'year' (a height by its epoch, the newest the tallest, 0.4 of the
   *  full height at 2020); with 'year' set `sink`/`sinkEnd` so they lower at the scene's end. */
  settle: 'floor',
  /** The epoch now appearing hatched, the cells flat with `height` 0. */
  hatch: false,
  /** The order of the cells inside an epoch: 'hash' (each by its id, a few frames apart) or
   *  'front' (outward from the city already built: the nearest to an older cell first, over the epoch's time). The
   *  order inside an epoch is the animation's, not the data's. */
  grow: 'hash' as 'hash' | 'front' | 'water',
  /** With 'water' the cells fill as a liquid from the side already built (core/hectare-rise.ts
   *  waterCorners), flat cells only. `halo` seconds: a fresh surface lit in its epoch's colour, fading over them to the
   *  legend's tone (0 none; off under reduced motion). */
  halo: 0,
  /** The epochs run as these groups, each the upper bound of
   *  a class of the legend (e.g. [1975, 2000, 2020]: before 1975, 1975-2000, 2000-2020), one longer wave each; the
   *  counter shows the group's range. [] = every epoch on its own. */
  groups: [] as number[],
  /** Seconds the outline of each new patch stays lit after the front reaches it, fading to nothing
   *  ('water' only; 0 none; off under reduced motion). */
  rim: 0,
  sink: 0,
  sinkEnd: 0,
};
export type HectareRiseLook = typeof HECTARE_RISE;
