import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'hud', label: 'Viewfinder and mini-globe', params: [sel('fx.hud.miniGlobeSource', 'mini-globe: the painted skin or MapLibre\'s globe', ['skin', 'map']), 
    b('fx.hud.status', 'status labels bottom-left'),
    b('fx.hud.viewfinder', 'viewfinder corners (export + photo mode)'), n('fx.hud.viewfinderSize', 'corner arm (% short side)', 1, 15, 0.5), n('fx.hud.viewfinderInset', 'inset (% short side)', 0, 10, 0.5), b('fx.hud.viewfinderCross', 'centre cross'),
    b('fx.hud.miniGlobe', 'mini-globe (export)'), n('fx.hud.miniGlobeSize', 'globe size (% frame h)', 5, 30, 0.5), sel('fx.hud.miniGlobePosition', 'globe corner', ['top-right', 'top-left', 'bottom-left']),
    b('fx.hud.tactical', 'tactical HUD over the map (reticle, values, telemetry)'), sel('fx.hud.tacticalMode', 'picture', ['normal', 'thermal', 'nvg', 'crt']),
  ] };
