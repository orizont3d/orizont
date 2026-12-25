import { n, c, b, type FxFamily } from '../params';

// Wind particles carried over an interpolated field of wind vectors (core/wind-field.ts). The parameter exists and is
// OFF and has no renderer of its own yet: it is an alias of fx.windFlow (core/environment/wind-alias.ts), so a look
// that names it lights the wind flow renderer. Both families stay in the panel; the label says so. (Was: no renderer
// reads it yet.) It says what the animation will carry: an interpolated field between real points, never a
// measurement.
export const family: FxFamily = { id: 'windParticles', label: 'Wind particles over the interpolated wind field (for now drawn by the wind flow renderer)', params: [b('fx.windParticles.enabled', 'on'), n('fx.windParticles.count', 'particles', 500, 20000, 500), n('fx.windParticles.speedUp', 'time speed-up (x)', 1, 200, 1), n('fx.windParticles.fade', 'trail persistence', 0.8, 0.995, 0.005), n('fx.windParticles.size', 'size (px)', 0.5, 4, 0.25), c('fx.windParticles.color', 'colour (empty = theme)')] };
