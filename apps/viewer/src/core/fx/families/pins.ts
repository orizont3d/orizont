import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'pins', label: 'Lollipop pins on the callouts', params: [
    n('fx.pins.stalk', 'stalk px (0 = none)', 0, 120, 2), c('fx.pins.stalkColor', 'stalk (empty = accent)'), n('fx.pins.stalkOpacity', 'stalk opacity', 0, 1, 0.05), b('fx.pins.pill', 'pill label'), b('fx.pins.paper', 'white box with a border (F26)'),
  ] };
