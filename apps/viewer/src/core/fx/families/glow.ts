import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'glow', label: 'Street glow (night)', params: [
    n('fx.glow.width', 'width x', 0.2, 3, 0.05), n('fx.glow.blur', 'blur x', 0.2, 3, 0.05), n('fx.glow.opacity', 'opacity x', 0, 2, 0.05),
    n('fx.glow.coreWhite', 'core whiteness', 0, 1, 0.05), n('fx.glow.spill', 'spill on facades', 0, 0.5, 0.01),
  ] };
