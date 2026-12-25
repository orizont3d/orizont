import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'labels', label: 'Labels', params: [n('fx.labels.size', 'area label size', 8, 16, 0.5), n('fx.labels.letterSpacing', 'letter spacing', 0, 0.4, 0.01), n('fx.labels.streetNameSpread', 'street name spread at z19', 1, 6, 0.25), b('fx.labels.hierarchy', 'names in classes: hills, neighbourhoods, towns')] };
