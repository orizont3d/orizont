import { n, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'innerGlow', label: 'Inner glow on the border (F2)', params: [b('fx.innerGlow.enabled', 'on'), n('fx.innerGlow.width', 'width (px at z14)', 2, 40, 1), n('fx.innerGlow.strength', 'strength', 0, 2, 0.05), txt('fx.innerGlow.color', 'colour (empty = accent)')] };
