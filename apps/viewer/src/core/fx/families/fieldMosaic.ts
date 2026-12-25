import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'fieldMosaic', label: 'Fields as a mosaic of parcels', params: [b('fx.fieldMosaic.enabled', 'on'), n('fx.fieldMosaic.opacity', 'opacity', 0, 1, 0.05), c('fx.fieldMosaic.edge', 'edge (empty = paper)')] };
