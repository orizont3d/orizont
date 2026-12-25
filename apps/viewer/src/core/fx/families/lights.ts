import { n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'lights', label: 'City lights', params: [n('lights.floor', 'at least (any hour)', 0, 1, 0.05)] };
