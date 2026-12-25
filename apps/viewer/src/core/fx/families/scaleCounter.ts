import { b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'scaleCounter', label: 'The map\'s scale 1:N at the frame\'s centre, in the clip (CSS 96 dpi pixel)', params: [b('fx.scaleCounter.enabled', 'on'), b('fx.scaleCounter.bare', 'the number alone, without "at the frame\'s centre"'), b('fx.scaleCounter.tiles', 'a second line: the basemap tiles\' zoom, generalised / full detail'), b('fx.scaleCounter.object', 'a third line: the objects drawn on top (OSM points, field details)')] };
