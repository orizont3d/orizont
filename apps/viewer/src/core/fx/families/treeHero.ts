import { n, b, type FxFamily } from '../params';

// The areas ([lng, lat, radius m] circles) come from the step or a preset; the panel tunes the rest.
export const family: FxFamily = { id: 'treeHero', label: 'Trees as the main image', params: [
    b('fx.treeHero.enabled', 'trees brought forward (in the step\'s areas, or everywhere)'), n('fx.treeHero.strength', 'density of the second drawing', 0, 1, 0.05), n('fx.treeHero.delay', 'rise after (s)', 0, 5, 0.1), n('fx.treeHero.seconds', 'rise over (s)', 0, 8, 0.1),
  ] };
