import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'treeFireflies', label: 'One still firefly a tree, its glow breathing (after the Fireflies Globe; full on the mapped trees, faint on the satellite model; a style)', params: [
    b('fx.treeFireflies.enabled', 'on'), n('fx.treeFireflies.modelShare', 'model treetops with one', 0, 1, 0.05),
    n('fx.treeFireflies.faint', 'model: size and glow x', 0, 1, 0.05), n('fx.treeFireflies.size', 'size', 0.5, 12, 0.1), c('fx.treeFireflies.color', 'colour'),
    n('fx.treeFireflies.pulse', 'glow pulse +-', 0, 0.5, 0.01), n('fx.treeFireflies.period', 'pulse seconds', 0.5, 12, 0.5), n('fx.treeFireflies.max', 'at most in view', 500, 40000, 500), n('fx.treeFireflies.lift', 'over the ground m (0 = in the crown)', 0, 20, 0.1),
  ] };
