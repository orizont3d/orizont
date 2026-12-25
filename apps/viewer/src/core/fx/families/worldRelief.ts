import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'worldRelief', label: 'World shaded relief on the globe', params: [b('fx.worldRelief.enabled', 'on'), txt('fx.worldRelief.src', 'raster tiles (pmtiles)'), n('fx.worldRelief.opacity', 'opacity', 0, 1, 0.05), n('fx.worldRelief.fadeFrom', 'in full up to zoom', 0, 10, 0.1), n('fx.worldRelief.fadeTo', 'gone at zoom', 0.5, 12, 0.1)] };
