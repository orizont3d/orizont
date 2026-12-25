import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'tissot', label: "Tissot's indicatrices (Web Mercator vs equal-area)", params: [b('fx.tissot.enabled', 'on'), n('fx.tissot.opacity', 'opacity', 0, 1, 0.05),
  n('fx.tissot.radiusKm', 'circle radius (km)', 0.5, 10, 0.5), n('fx.tissot.spacingKm', 'spacing (km)', 3, 40, 1), n('fx.tissot.reach', 'nodes each way', 1, 6, 1),
  txt('fx.tissot.compareName', 'compared place'), n('fx.tissot.compareLat', 'compared latitude', -80, 80, 0.01)] };
