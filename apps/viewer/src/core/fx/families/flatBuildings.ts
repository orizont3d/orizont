import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'flatBuildings', label: 'Flat buildings color', params: [b('fx.flatBuildings.enabled', 'on'), txt('fx.flatBuildings.color', 'color'), n('fx.flatBuildings.opacity', 'opacity', 0, 1, 0.05)] };
