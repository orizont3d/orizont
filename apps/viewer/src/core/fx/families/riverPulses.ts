import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'riverPulses', label: 'Rivers with pulses downstream, basin outline', params: [
    b('fx.riverPulses.enabled', 'on (places with the rivers data)'), c('fx.riverPulses.color', 'lines'), c('fx.riverPulses.pulseColor', 'pulses'), n('fx.riverPulses.opacity', 'opacity', 0, 1, 0.05),
    n('fx.riverPulses.widthMain', "the place's river (px)", 0.5, 8, 0.1), n('fx.riverPulses.widthRiver', 'other rivers (px)', 0.5, 8, 0.1), n('fx.riverPulses.widthCanal', 'canals (px)', 0.5, 8, 0.1), n('fx.riverPulses.widthStream', 'streams (px)', 0.3, 6, 0.1),
    b('fx.riverPulses.tributariesOnly', 'streams: tributaries only'), n('fx.riverPulses.spacing', 'metres between pulses', 500, 30000, 500), n('fx.riverPulses.speed', 'pulse speed (m/s of the clip)', 0, 12000, 100), n('fx.riverPulses.pulse', 'pulse strength', 0, 1, 0.05), n('fx.riverPulses.fadeIn', 'lines come in (s)', 0, 5, 0.1),
    b('fx.riverPulses.basin', 'basin outline (modelled)'), c('fx.riverPulses.basinColor', 'basin outline'), n('fx.riverPulses.basinWidth', 'basin outline (px)', 0.5, 6, 0.1), n('fx.riverPulses.basinDash', 'dash (m)', 100, 8000, 100), n('fx.riverPulses.basinGap', 'gap (m)', 0, 8000, 100),
    n('fx.riverPulses.basinIn', 'outline comes in (s)', 0, 5, 0.1), n('fx.riverPulses.basinOutAt', 'outline fades from (s into the step, 0 = stays)', 0, 60, 0.5), n('fx.riverPulses.basinOutSeconds', 'outline fade (s)', 0.2, 6, 0.1),
  ] };
