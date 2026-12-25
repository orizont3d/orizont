import { n, sel, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'heat', label: 'Lit zones', params: [
    sel('fx.heat.services', 'services drawn as', ['rings', 'glow']), txt('fx.heat.ramp', 'ramp (comma colours; empty = the module)'), n('fx.heat.radius', 'radius x', 0.3, 3, 0.05), n('fx.heat.intensity', 'intensity x', 0.2, 4, 0.05), n('fx.heat.opacity', 'opacity x', 0, 1.2, 0.05),
  ] };
