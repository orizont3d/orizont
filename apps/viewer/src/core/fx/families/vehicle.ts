import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'vehicle', label: 'Vehicle', params: [
    c('fx.vehicle.body', 'body'), c('fx.vehicle.glass', 'glass'), c('fx.vehicle.warm', 'headlights'), c('fx.vehicle.tail', 'tail lights'),
    n('fx.vehicle.beamLength', 'beam length m', 4, 60, 1), n('fx.vehicle.beamWidth', 'beam width m', 2, 20, 0.5), n('fx.vehicle.beamOpacity', 'beam opacity', 0, 1, 0.05),
    n('fx.vehicle.trailSeconds', 'trail s', 0, 20, 0.5), n('fx.vehicle.contrailWidth', 'contrail width m', 0, 10, 0.1), n('fx.vehicle.contrailOpacity', 'contrail opacity', 0, 1, 0.05),
    n('fx.vehicle.tailTrailWidth', 'tail streak width m', 0, 2, 0.05), n('fx.vehicle.tailTrailOpacity', 'tail streak opacity', 0, 1, 0.05),
    b('fx.vehicle.compass', 'compass under the car'), n('fx.vehicle.compassSize', 'compass diameter m', 4, 20, 0.5), n('fx.vehicle.compassOpacity', 'compass opacity', 0, 1, 0.05),
  ] };
