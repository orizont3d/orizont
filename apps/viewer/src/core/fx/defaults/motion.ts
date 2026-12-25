import { motionKitDefaults } from '../../motion-kit/options';

// `themeSwap`: the theme crossfade. The rest is the motion kit: `text`, `trim`, `callouts`, `labels`, `field`,
// `wiggle`, each off until a story's step asks for it (`fx.motion.<name>.enabled`).
export const motion = () => ({ themeSwap: 0, ...motionKitDefaults() });
