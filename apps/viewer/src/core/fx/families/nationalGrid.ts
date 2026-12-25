import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'nationalGrid', label: 'Stereo70 national grid', params: [b('fx.nationalGrid.enabled', 'on'), n('fx.nationalGrid.opacity', 'opacity', 0, 1, 0.05), b('fx.nationalGrid.labels', 'labels'), n('fx.nationalGrid.width', 'width (px, 0 = by zoom)', 0, 3, 0.1)] };
