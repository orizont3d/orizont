import { n, c, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'sunriseFront', label: 'The sunrise front (a band of warm light away from the real Sun) and the dawn on the same theme', params: [
    b('fx.sunriseFront.enabled', 'on'), txt('fx.sunriseFront.from', 'from (HH:MM, local)'), txt('fx.sunriseFront.to', 'to (HH:MM, local)'), n('fx.sunriseFront.seconds', 'seconds in a clip (0 = on the clock)', 0, 20, 0.5),
    n('fx.sunriseFront.reach', 'reach from the centre (m)', 500, 12000, 100), n('fx.sunriseFront.width', 'soft edge (m)', 100, 4000, 50), n('fx.sunriseFront.tail', 'warm crest behind it (m)', 200, 8000, 100),
    c('fx.sunriseFront.warm', 'crest colour'), n('fx.sunriseFront.warmStrength', 'crest strength', 0, 1, 0.02), c('fx.sunriseFront.day', 'day lift colour'), n('fx.sunriseFront.dayStrength', 'day lift strength', 0, 0.6, 0.01),
    txt('fx.sunriseFront.below', 'stays under the layer'), b('fx.sunriseFront.light', 'the walls\' light through the dawn'), b('fx.sunriseFront.sky', 'the dawn sky'), b('fx.sunriseFront.shadowFade', 'the cast shadows fade in'), b('fx.sunriseFront.dimLights', 'the city\'s lights go out with the dawn'),
    b('fx.sunriseFront.dust', 'decorative: dust in the light'), b('fx.sunriseFront.rays', 'decorative: stylised rays on the ground'), b('fx.sunriseFront.solarpunk', 'decorative: a peach to pale blue sky'),
  ] };
