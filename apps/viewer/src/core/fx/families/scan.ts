import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'scan', label: 'Scanner', params: [b('fx.scan.enabled', 'scanner over the map'), sel('fx.scan.inside', 'inside', ['year', 'xray', 'historic']), sel('fx.scan.shape', 'shape', ['band', 'circle']), n('fx.scan.width', 'band width (share)', 0.05, 0.6, 0.01), n('fx.scan.period', 'sweep seconds', 3, 30, 1)] };
