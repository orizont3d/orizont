import { n, c, b, txt, type FxFamily } from '../params';

export const family: FxFamily = { id: 'mobility', label: 'A day of modeled movement: light at night, ink and shadows by day', params: [
    b('fx.mobility.enabled', 'on'), txt('fx.mobility.src', 'the model\'s file (place data)'), b('fx.mobility.walk', 'modeled walks'), b('fx.mobility.transit', 'scheduled public transport runs'),
    n('fx.mobility.share', 'share of the trips drawn', 0.05, 1, 0.05), n('fx.mobility.intensity', 'strength', 0, 1.5, 0.05),
    n('fx.mobility.trailNight', 'night afterglow (clock s)', 60, 3600, 30), n('fx.mobility.trailDay', 'day ink tail (clock s)', 60, 7200, 60), n('fx.mobility.fade', 'tail fade', 0.5, 4, 0.1),
    n('fx.mobility.widthNight', 'night halo width px', 1, 24, 0.5), n('fx.mobility.widthDay', 'day ink width px', 0.5, 8, 0.1), n('fx.mobility.headNight', 'night head px', 2, 48, 1), n('fx.mobility.headDay', 'day head px', 1, 16, 0.5),
    c('fx.mobility.walkNight', 'on foot, as light'), c('fx.mobility.transitNight', 'public transport, as light'), c('fx.mobility.walkDay', 'on foot, as ink'), c('fx.mobility.transitDay', 'public transport, as ink'),
    n('fx.mobility.sunNight', 'light up to this Sun altitude (deg)', -18, 0, 0.5), n('fx.mobility.sunDay', 'ink from this Sun altitude (deg)', -6, 12, 0.5), n('fx.mobility.twinkle', 'breathing depth at night (0 = steady)', 0, 0.8, 0.05),
    n('fx.mobility.shadowHeight', 'day shadow: figure height m (not to scale)', 0, 80, 1), n('fx.mobility.shadowMax', 'day shadow: longest m', 20, 800, 10), n('fx.mobility.shadowOpacity', 'day shadow strength', 0, 0.8, 0.02), n('fx.mobility.lift', 'above the ground m', 0, 20, 0.5),
  ] };
