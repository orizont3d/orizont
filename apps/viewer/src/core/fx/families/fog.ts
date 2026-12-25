import { b, n, type FxFamily } from '../params';

export const family: FxFamily = { id: 'fog', label: 'Fog and sky', params: [
    n('fx.fog.groundBlend', 'ground blend', 0, 1, 0.01), n('fx.fog.horizonBlend', 'horizon blend', 0, 1, 0.01), n('fx.fog.skyHorizonBlend', 'sky-horizon blend', 0, 1, 0.01), n('fx.fog.silhouette', 'trees as silhouettes in dense height fog', 0, 1, 0.05), b('fx.fog.neutral', 'neutral ground haze (no warm ground at the sunset)'),
  ] };
