import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'unknownStripes', label: 'Stripes for unknown hours', params: [b('fx.unknownStripes.enabled', 'on'), n('fx.unknownStripes.angle', 'angle (deg)', 0, 90, 5), n('fx.unknownStripes.period', 'stripe period (px)', 3, 16, 1), n('fx.unknownStripes.opacity', 'opacity', 0, 1, 0.05)] };
