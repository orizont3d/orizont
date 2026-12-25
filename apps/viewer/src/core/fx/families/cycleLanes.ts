import { b, c, type FxFamily } from '../params';

export const family: FxFamily = { id: 'cycleLanes', label: 'The painted cycle lanes OSM maps on the carriageway (cycleway=lane), from zoom 16', params: [b('fx.cycleLanes.enabled', 'on'), c('fx.cycleLanes.color', 'paint')] };
