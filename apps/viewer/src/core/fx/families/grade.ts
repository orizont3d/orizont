import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'grade', label: 'Vignette, grain, grade', params: [
    sel('fx.grade.lut', 'colour grade', ['', 'warm-film', 'cool-steel', 'faded', 'day-photo', 'golden-photo', 'neon-night', 'film-day', 'film-golden', 'film-night']), sel('fx.grade.tone', 'tone curve (AgX)', ['', 'agx']), n('fx.grade.toneExposure', 'tone exposure', 0.5, 3, 0.05), n('fx.grade.toneMix', 'tone share', 0, 1, 0.05), n('fx.grade.suppressGreen', 'green suppression', 0, 0.5, 0.01), b('fx.grade.live', 'the grade on the map too'), n('fx.grade.vignette', 'vignette', 0, 1, 0.02), n('fx.grade.vignetteRadius', 'vignette starts at', 0, 1, 0.02), b('fx.grade.vignetteLive', 'the vignette on the map too'), n('fx.grade.grain', 'grain', 0, 1, 0.02),
    n('fx.grade.warmth', 'warmth (- cool, + warm)', -1, 1, 0.02), n('fx.grade.exposure', 'exposure', 0.5, 1.5, 0.02),
  ] };
