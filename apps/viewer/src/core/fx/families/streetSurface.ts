import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'streetSurface', label: 'Street level: asphalt, kerb, slabs, the Sun\'s sheen', params: [
    b('fx.streetSurface.enabled', 'on'), n('fx.streetSurface.fromZoom', 'from zoom', 17.6, 22, 0.1), n('fx.streetSurface.range', 'metres around the camera', 100, 800, 10),
    n('fx.streetSurface.kerbHeight', 'kerb height (m)', 0, 0.25, 0.01), n('fx.streetSurface.walkWidth', 'footway width (m)', 0, 4, 0.05), n('fx.streetSurface.slab', 'slab size (m)', 0.2, 1.5, 0.05), n('fx.streetSurface.gloss', 'Sun sheen', 0, 2, 0.05), n('fx.streetSurface.wear', 'wear', 0, 1.5, 0.05),
    c('fx.streetSurface.asphalt', 'asphalt'), c('fx.streetSurface.footway', 'footway'), c('fx.streetSurface.kerb', 'kerb'), c('fx.streetSurface.paint', 'paint'),
  ] };
