import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'simulator', label: 'Aerial simulator look: palette per building, window tints, roof railings, obstacle lights (decorative; needs fx.facadeShader and fx.buildingDetail)', params: [
    b('fx.simulator.enabled', 'on'), n('fx.simulator.palette', 'palette colour over the building\'s (a tagged colour always wins)', 0, 1, 0.05),
    n('fx.simulator.lowH', 'brick and brownstone up to m', 0, 60, 1), n('fx.simulator.tallH', 'limestone and concrete from m', 10, 200, 1),
    n('fx.simulator.windowTint', 'a tint per window', 0, 1, 0.05), n('fx.simulator.warmShare', 'warm windows share', 0, 1, 0.01), n('fx.simulator.coolShare', 'cool windows share', 0, 1, 0.01),
    b('fx.simulator.railing', 'railing over the parapets'), n('fx.simulator.railingHeight', 'railing height m', 0.2, 1.2, 0.05), n('fx.simulator.railingFromH', 'railing from building height m', 0, 60, 1), n('fx.simulator.railingPosts', 'a post every m (0 = corners)', 0, 12, 0.5),
    n('fx.simulator.aviation', 'obstacle lights (0 = none)', 0, 1, 0.05), n('fx.simulator.aviationShare', 'on this share of the tallest in view', 0, 0.3, 0.01), n('fx.simulator.aviationMinH', 'never under m', 0, 200, 1),
    n('fx.simulator.aviationDay', 'share kept by day', 0, 1, 0.05), c('fx.simulator.aviationColor', 'light colour'),
    b('fx.simulator.glassByHeight', 'glass by height (decorative, not the material; off = the data\'s rule)'), n('fx.simulator.glassShare', 'share in glass from the tall height', 0, 1, 0.05), n('fx.simulator.fins', 'vertical fins on the curtain walls', 0, 1, 0.05),
    b('fx.simulator.landmarks', 'decorative crowns on the landmarks whose shape the data lacks'), b('fx.simulator.hud', 'simulator HUD over the map (UI only)')] };
