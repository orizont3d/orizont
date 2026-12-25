import { n, c, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'snow', label: 'Snow on the roofs', params: [
    sel('fx.snow.cover', 'cover', ['off', 'real', 'on']), c('fx.snow.color', 'snow colour'), n('fx.snow.fullAtM', 'white from depth m', 0.01, 0.3, 0.01),
  ] };
