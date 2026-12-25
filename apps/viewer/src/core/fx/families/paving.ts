import { b, c, n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'paving', label: 'The mapped paving at street zoom (OSM surface=sett / paving_stones; texture illustrative)', params: [b('fx.paving.enabled', 'on'), n('fx.paving.fromZoom', 'from zoom', 15, 20, 0.5), c('fx.paving.color', 'stone'), c('fx.paving.joint', 'joints')] };
