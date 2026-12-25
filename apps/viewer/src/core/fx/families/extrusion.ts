import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'extrusion', label: 'Extrusions', params: [
    sel('fx.extrusion.mode', 'buildings colour', ['ramp', 'mono', 'use', 'grey', 'hue']), sel('fx.extrusion.fallback', 'while the 3D volumes load', ['native', 'mesh']), c('fx.extrusion.color', 'mono colour (empty = ramp top)'), c('fx.extrusion.unknownColor', 'unknown height colour (empty = grey)'),
    n('fx.extrusion.opacity', 'buildings opacity', 0, 1, 0.01), b('fx.extrusion.verticalGradient', 'vertical gradient'),
    n('fx.extrusion.contactShadow', 'contact shadow', 0, 1, 0.05), n('fx.extrusion.contactWidth', 'contact shadow width px', 1, 20, 0.5),
    n('fx.extrusion.hue.turn', 'hue mode: hue turn per metre', 0.0005, 0.02, 0.0005), n('fx.extrusion.hue.offset', 'hue mode: hue at 0 m', 0, 1, 0.01), n('fx.extrusion.hue.saturation', 'hue mode: saturation', 0, 1, 0.01), n('fx.extrusion.hue.value', 'hue mode: value', 0, 1, 0.01), n('fx.extrusion.hue.step', 'hue mode: metres between stops', 5, 60, 5), n('fx.extrusion.hue.maxH', 'hue mode: last stop m', 30, 660, 10), n('fx.extrusion.hue.glow', 'hue mode: glow at the foot (0 = none)', 0, 1, 0.05), n('fx.extrusion.hue.glowWidth', 'hue mode: glow width px', 2, 40, 1), n('fx.extrusion.hue.emissive', 'hue mode, 3D shader: the buildings\' own light (known heights)', 0, 1, 0.01), n('fx.extrusion.hue.bloom', 'hue mode, 3D shader: into the bloom (known heights)', 0, 3, 0.05),
    b('fx.extrusion.shader', 'volumes drawn by our shader (same look; needed by fx.aerial)'),
    n('fx.hex.heightScale', 'hexagon height x', 0, 5, 0.05), n('fx.hex.floor', 'hexagon floor m', 0, 60, 1), n('fx.hex.opacity', 'hexagon opacity', 0, 1, 0.01), n('fx.hex.fadeFrom', 'hexagons fade from zoom', 10, 20, 0.1), n('fx.hex.fadeTo', 'hexagons faded by zoom', 10, 20, 0.1), n('fx.hex.fadeMin', 'hexagon opacity when faded', 0, 1, 0.01),
  ] };
