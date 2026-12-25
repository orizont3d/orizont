import { n, c, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'artGlobe', label: 'Hazards: the World Earthquakes Art globe as the clip\'s opening (the Three.js scene over the map, cross-fading into it; the points from fx.quakePulses)', params: [
    b('fx.artGlobe.enabled', 'on (a clip step; the next step takes the cross-fade)'), b('fx.artGlobe.edge', 'cross-fade starts when the globe\'s silhouette has passed the frame\'s edges'), n('fx.artGlobe.fadeAt', 'cross-fade starts (s into the next step; without the edge rule)', 0, 4, 0.1), n('fx.artGlobe.fade', 'cross-fade lasts (s)', 0.2, 3, 0.1),
    n('fx.artGlobe.ripple', 'ripple at the place\'s event, once (s, 0 = none)', 0, 3, 0.1), n('fx.artGlobe.rippleSize', 'ripple reaches (px on the 1080 frame)', 20, 200, 2),
    b('fx.artGlobe.land', 'land faces (the lines stay)'), b('fx.artGlobe.through', 'events behind the planet show through (as the original)'), c('fx.artGlobe.bg', 'page behind the globe (the original: black)'),
  ] };
