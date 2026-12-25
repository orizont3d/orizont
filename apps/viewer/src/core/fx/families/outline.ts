import { n, c, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'outline', label: 'A thin outline from a file of the app (apps/viewer/public/geo)', params: [b('fx.outline.enabled', 'on'), txt('fx.outline.file', 'file (e.g. geo/central-park.geojson)'), n('fx.outline.width', 'width px', 0.5, 6, 0.1), n('fx.outline.opacity', 'opacity', 0, 1, 0.05), c('fx.outline.color', 'colour (empty = ink)')] };
