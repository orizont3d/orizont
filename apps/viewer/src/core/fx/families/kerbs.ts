import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'kerbs', label: 'Kerbs and sidewalks with volume', params: [b('fx.kerbs.enabled', 'on (places with the blocks source)'), n('fx.kerbs.height', 'kerb height m', 0.05, 0.4, 0.01), c('fx.kerbs.color', 'kerb (empty = theme grey)'), c('fx.kerbs.sidewalkColor', 'sidewalk (empty = theme grey)')] };
