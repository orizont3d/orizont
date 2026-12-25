import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'riverBanks', label: 'The Somes renatured: stepped grass and stone banks, reeds', params: [
    b('fx.riverBanks.enabled', 'on'), n('fx.riverBanks.range', 'metres around the camera', 100, 800, 10), n('fx.riverBanks.steps', 'terraces', 1, 5, 1), n('fx.riverBanks.tread', 'terrace depth (m)', 1, 5, 0.1),
    n('fx.riverBanks.rise', 'terrace rise (m)', 0.1, 0.6, 0.01), n('fx.riverBanks.reeds', 'reeds height (m)', 0, 2.5, 0.05), n('fx.riverBanks.reedShare', 'reeds share', 0, 1, 0.05),
    c('fx.riverBanks.grass', 'grass'), c('fx.riverBanks.stone', 'stone'), c('fx.riverBanks.reed', 'reeds'),
  ] };
