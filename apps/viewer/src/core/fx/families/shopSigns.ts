import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'shopSigns', label: 'Shop signs: the OSM names on their walls (F21, street detail)', params: [b('fx.shopSigns.enabled', 'on'), c('fx.shopSigns.board', 'board'), c('fx.shopSigns.ink', 'letters'), n('fx.shopSigns.minZoom', 'from zoom', 15, 19, 0.25)] };
