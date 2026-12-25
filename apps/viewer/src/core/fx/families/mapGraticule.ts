import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'mapGraticule', label: 'Graticule on the map', params: [b('fx.mapGraticule.enabled', 'on'), txt('fx.mapGraticule.color', 'ink (empty = theme)'), n('fx.mapGraticule.opacity', 'opacity', 0.05, 1, 0.01)] };
