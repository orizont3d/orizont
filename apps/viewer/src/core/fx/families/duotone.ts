import { n, c, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'duotone', label: 'Duotone (after the 2022 maps)', params: [
    sel('fx.duotone.preset', 'look', ['off', 'pink-sunset', 'seafoam', 'purple-light', 'custom']), c('fx.duotone.dark', 'custom: dark'), c('fx.duotone.light', 'custom: light'),
    n('fx.duotone.strength', 'strength', 0, 1, 0.05),
  ] };
