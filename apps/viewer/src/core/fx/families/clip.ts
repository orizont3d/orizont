import { b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'clip', label: 'Clip frame', params: [b('fx.timecode.enabled', 'timecode in the corner'), b('fx.keys.enabled', 'key capsule while driving'), b('fx.stats.enabled', 'renderer / FPS capsule')] };
