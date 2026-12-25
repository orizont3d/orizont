import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'ascii', label: 'City of letters on the export', params: [b('fx.ascii.enabled', 'on'), n('fx.ascii.cell', 'cell px at 1080 p', 6, 24, 1), c('fx.ascii.color', 'glyph colour')] };
