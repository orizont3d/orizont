import { n, type FxFamily } from '../params';

// The motion kit's techniques (fx.motion.text,.trim,.callouts,.labels,.field,.wiggle) are asked for by a story's
// step, with their own places and timings, so they have no slider here.
export const family: FxFamily = { id: 'motion', label: 'Theme crossfade', params: [n('fx.motion.themeSwap', 'crossfade seconds (0 = at once)', 0, 3, 0.1)] };
