import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'reveal', label: 'Reveal by year (M3)', params: [
    n('fx.reveal.rise', 'rise over years', 0, 15, 0.5), n('fx.reveal.yearsPerSecond', 'years per second', 1, 40, 1), n('fx.reveal.newSince', 'new = younger than (years)', 0, 50, 1),
    c('fx.reveal.newColor', 'new colour (empty = accent)'), b('fx.reveal.hatchNew', 'hatch the new'), c('fx.reveal.unknown', 'unknown year colour (empty = grey)'), n('fx.reveal.unknownHeight', 'unknown year height m', 0, 30, 1),
    n('fx.reveal.counterSize', 'year counter size (% frame h)', 0, 20, 0.5), n('fx.reveal.hold', 'hold at the end s', 0, 6, 0.5),
  ] };
