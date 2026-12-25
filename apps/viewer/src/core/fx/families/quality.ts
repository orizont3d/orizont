import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'quality', label: 'Automatic quality', params: [
    b('fx.quality.auto', 'step down when slow (pixel ratio, bloom, particles, clouds, fog)'), n('fx.quality.low', 'down below fps', 15, 55, 1),
    n('fx.quality.high', 'up above fps', 30, 60, 1), n('fx.quality.maxLevel', 'lowest level', 1, 3, 1),
  ] };
