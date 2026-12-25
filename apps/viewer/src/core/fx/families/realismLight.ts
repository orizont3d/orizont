import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'realismLight', label: 'The realism light (four presets by the real Sun\'s elevation)', params: [
    b('fx.realismLight.enabled', 'on'), n('fx.realismLight.exposure', 'exposure (his light into this frame)', 0.1, 1.2, 0.01),
    b('fx.realismLight.env', 'the baked sky for reflections, ambient and haze (off = its two colours)'),
    sel('fx.realismLight.shadows', 'the Sun\'s shadows on the 3D layers', ['csm', 'field']),
    b('fx.realismLight.haze', 'the aerial haze on the buildings (his density, 900 m)'),
  ] };
