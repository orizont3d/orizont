import { n, c, type FxFamily } from '../params';

export const family: FxFamily = { id: 'viewshed', label: 'Viewshed (Sight, live)', params: [
    n('fx.viewshed.eye', 'eye at a clicked point m', 0.5, 100, 0.5), n('fx.viewshed.radiusKm', 'radius km', 2, 30, 1), n('fx.viewshed.maxPx', 'raster px across', 256, 2048, 128),
    n('fx.viewshed.seenOpacity', 'seen opacity', 0, 1, 0.02), c('fx.viewshed.seen', 'seen colour (accent if empty)'), n('fx.viewshed.unseenOpacity', 'hidden opacity', 0, 1, 0.02), c('fx.viewshed.unseen', 'hidden colour'),
    n('fx.viewshed.refraction', 'refraction', 0, 0.3, 0.01),
  ] };
