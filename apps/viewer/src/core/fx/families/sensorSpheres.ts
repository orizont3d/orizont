import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sensorSpheres', label: 'Real sensors as spheres', params: [b('fx.sensorSpheres.enabled', 'on'), n('fx.sensorSpheres.base', 'smallest radius (m)', 0.5, 10, 0.5), n('fx.sensorSpheres.perUnit', 'growth with PM2.5', 0.1, 3, 0.05), n('fx.sensorSpheres.opacity', 'opacity', 0.1, 0.9, 0.02)] };
