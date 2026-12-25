import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = {
  id: 'dishMorph', label: 'Map to dish and back',
  params: [
    b('fx.dishMorph.enabled', 'on'), sel('fx.dishMorph.layout', 'dish', ['bowl', 'layered', 'tray']), sel('fx.dishMorph.groupKey', 'group by', ['kind', 'cuisine']),
    n('fx.dishMorph.minGroup', 'smallest named group (places)', 1, 200, 1), n('fx.dishMorph.maxNamed', 'named groups at most', 0, 4, 1),
    b('fx.dishMorph.auto', 'run on the step clock'), n('fx.dishMorph.progress', 'progress (when not on the clock)', 0, 1, 0.01),
    n('fx.dishMorph.startAt', 'travel starts (s)', 0, 30, 0.1), n('fx.dishMorph.travel', 'travel (s)', 0.2, 10, 0.1), n('fx.dishMorph.hold', 'hold (s)', 0, 60, 0.1), n('fx.dishMorph.back', 'way back (s)', 0.2, 10, 0.1),
    n('fx.dishMorph.stagger', 'one after another', 0, 0.9, 0.05), n('fx.dishMorph.radius', 'plate radius (of the shorter side)', 0.05, 0.5, 0.01),
    n('fx.dishMorph.cx', 'plate center x', 0, 1, 0.01), n('fx.dishMorph.cy', 'plate center y', 0, 1, 0.01), n('fx.dishMorph.mapDot', 'dot on the map (px)', 0.5, 12, 0.5), b('fx.dishMorph.dividers', 'lines between ingredients'), n('fx.dishMorph.plateFill', 'plate covers the map', 0, 1, 0.02), sel('fx.dishMorph.palette', 'group colors', ['unit', 'taste']), b('fx.dishMorph.whole', 'the step starts with the dish whole'), n('fx.dishMorph.slideTo', 'in 16:9 the dish slides to x (-1 = stays)', -1, 1, 0.01), n('fx.dishMorph.slideS', 'the slide (s)', 0, 3, 0.1), b('fx.dishMorph.labels', 'direct labels on the tray layers'), n('fx.dishMorph.labelsAlpha', 'labels opacity', 0, 1, 0.05),
  ],
};
