import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'chase-plane', label: 'Drive camera: plane', params: [
    n('fx.chase.plane.height', 'height above plane m', 40, 600, 10), n('fx.chase.plane.pitch', 'tilt', 20, 85, 1), n('fx.chase.plane.below', 'plane below centre', 0, 20, 0.5),
  ] };
