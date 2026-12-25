import { TASTE_INK, TASTE_OUTLINE_OPACITY, TASTE_OUTLINE_WIDTH, TASTE_PAPER, TASTE_RAMP, TASTE_REST, TASTE_STOPS } from '../../taste-palette';

// The prisms OPAQUE (the video kit's rule 0: no opacity, no dimTo), their colors from core/taste-palette.ts: the ramp
// on the restaurants, the ink's ground outline, the market's hatch in ink on an opaque paper cap, the rest of the
// cells (top10) in an opaque neutral. `rise` = seconds the prisms take to grow out of the paper, after `riseDelay` (0
// = at full height at once; core/taste-rise.ts).
export const tasteLandscape = () => ({ enabled: false, perCafe: 30, top10: false, rise: 0, riseDelay: 0.4,
  ramp: [...TASTE_RAMP] as string[], stops: [...TASTE_STOPS] as number[],
  outline: TASTE_INK, outlineOpacity: TASTE_OUTLINE_OPACITY, outlineWidth: TASTE_OUTLINE_WIDTH,
  ink: TASTE_INK, paper: TASTE_PAPER, rest: TASTE_REST });
