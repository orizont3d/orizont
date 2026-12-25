import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'noiseWaves', label: 'Sound waves over the streets', params: [b('fx.noiseWaves.enabled', 'on (with the street noise layer)'), n('fx.noiseWaves.metresPerDb', 'height per dB (m)', 0.5, 6, 0.1), n('fx.noiseWaves.base', 'quiet floor (dB)', 30, 55, 1), n('fx.noiseWaves.opacity', 'opacity', 0.1, 1, 0.02), n('fx.noiseWaves.scanSpeed', 'rising lines speed', 0, 0.5, 0.01), b('fx.noiseWaves.night', 'roads fall with the hourly traffic')] };
