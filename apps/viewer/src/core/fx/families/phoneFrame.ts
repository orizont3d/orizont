import { c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'phoneFrame', label: 'Phone frame on the export', params: [b('fx.phoneFrame.enabled', 'on'), c('fx.phoneFrame.from', 'gradient from'), c('fx.phoneFrame.to', 'gradient to')] };
