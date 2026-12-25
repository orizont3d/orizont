import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'xray', label: 'X-ray globe, the Vrancea nest', params: [b('fx.xray.enabled', 'on'), n('fx.xray.veil', 'veil', 0, 1, 0.05), n('fx.xray.depthScale', 'depth scale (1 = real)', 0.5, 6, 0.5), n('fx.xray.size', 'point size at M4 (px)', 1, 10, 0.5), c('fx.xray.shallow', 'shallow colour'), c('fx.xray.deep', 'deep colour')] };
