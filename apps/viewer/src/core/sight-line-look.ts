// The computed line of sight on the map (map/sight-line.ts), its look (fx.sightLine.*).
export const SIGHT_LINE = {
  enabled: false,
  /** The target: a probe of the place's first viewpoint (place.json viewpoints[0].probes[].id). */
  probe: 'west-city',
  /** Terrain Tiles' zoom the ground is read at (the pipeline's bare ground: 12). */
  zoom: 12,
  width: 3,
  opacity: 0.95,
  /** The line's colour ('' = the theme's accent). */
  color: '',
  /** The scan: a bright head running from the eye to the target, one pass every `period` seconds, `head` of the
   *  line's length bright behind it (core/sight-scan.ts). */
  scan: true,
  period: 2.4,
  head: 0.18,
  /** The target building, by the tiles' `id`, drawn in `targetColor` ('' = the line's colour); '' = none. */
  target: '',
  targetColor: '',
  /** The eye drawn as a mark of its own, a core of
   *  `eyeRadius` px in the line's colour inside a soft halo `eyeHalo` times wider; `eyeOnly` draws the eye without a line
   *  (the question's step, before any line is cast). */
  eyeRadius: 7,
  eyeHalo: 2.6,
  eyeOnly: false,
  /** The eye's colour ('' = the line's). */
  eyeColor: '',
  /** The scan's tail, the line's opacity behind the head (0 = the head alone, the line's faint base under it). */
  tail: 0.3,
};
export type SightLineLook = typeof SIGHT_LINE;
