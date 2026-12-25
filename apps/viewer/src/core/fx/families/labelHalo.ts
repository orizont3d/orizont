import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'labelHalo', label: 'Readable labels, adaptive halo (F8)', params: [b('fx.labelHalo.enabled', 'on'), n('fx.labelHalo.minWidth', 'least halo (px)', 0.5, 4, 0.1)] };
