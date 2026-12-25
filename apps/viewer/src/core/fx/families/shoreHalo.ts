import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'shoreHalo', label: 'Halo along the water (F7)', params: [b('fx.shoreHalo.enabled', 'on'), n('fx.shoreHalo.strength', 'strength', 0, 2, 0.05), txt('fx.shoreHalo.color', 'colour (empty = by theme)')] };
