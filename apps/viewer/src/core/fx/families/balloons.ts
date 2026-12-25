import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'balloons', label: 'Hot air balloons on click (decoration, not data)', params: [
    b('fx.balloons.enabled', 'on (click the map, or the Release button)'), n('fx.balloons.max', 'in the air at most', 1, 80, 1), n('fx.balloons.size', 'envelope height m', 5, 80, 1),
    n('fx.balloons.rise', 'rise m / s', 0.5, 12, 0.5), n('fx.balloons.ceiling', 'fades out by m above the launch', 40, 800, 10), n('fx.balloons.sway', 'drift m', 0, 20, 0.5),
    n('fx.balloons.stripes', 'gores', 2, 24, 2), c('fx.balloons.colorA', 'stripe A (empty = by balloon)'), c('fx.balloons.colorB', 'stripe B (empty = by balloon)'),
    n('fx.balloons.release', 'released by themselves when turned on (clips)', 0, 40, 1), n('fx.balloons.releaseRadius', 'those: within m of the center', 50, 2000, 50),
  ] };
