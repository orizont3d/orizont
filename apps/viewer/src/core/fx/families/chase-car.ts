import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'chase-car', label: 'Drive camera: car', params: [
    n('fx.chase.car.height', 'eye height m', 20, 400, 5), n('fx.chase.car.pitch', 'tilt', 20, 85, 1), n('fx.chase.car.ahead', 'look ahead m', 0, 80, 1),
  ] };
