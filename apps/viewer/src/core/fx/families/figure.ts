import { c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'figure', label: 'People at human scale', params: [b('fx.figure.enabled', 'a standing figure (story focus or view centre)'), b('fx.figure.walker', 'a walker on the ride\'s route'), c('fx.figure.color', 'clothes colour (empty = the theme\'s accent)')] };
