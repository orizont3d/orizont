import { c, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'routeRibbon', label: 'A real transit line as a glowing ribbon', params: [b('fx.routeRibbon.enabled', 'on'), txt('fx.routeRibbon.ref', 'line ref (e.g. 35, 24B)'), c('fx.routeRibbon.from', 'from'), c('fx.routeRibbon.to', 'to')] };
