import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'reflections', label: 'Reflections in real water', params: [b('fx.reflections.enabled', 'on (inside the water polygons only)'), n('fx.reflections.opacity', 'opacity', 0.1, 0.9, 0.05), c('fx.reflections.tint', 'tint'), b('fx.reflections.ripples', 'ripples on the water'), n('fx.reflections.rippleOpacity', 'ripples opacity', 0, 1, 0.05), n('fx.reflections.rippleScale', 'ripples scale', 0.002, 0.2, 0.002), c('fx.reflections.rippleColor', 'ripples colour')] };
