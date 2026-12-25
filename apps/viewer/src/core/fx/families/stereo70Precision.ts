import { b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'stereo70Precision', label: 'Stereo 70 precision layers', params: [b('fx.stereo70Precision.circle', 'circle k = 1'), b('fx.stereo70Precision.errors', 'web map residual x100')] };
