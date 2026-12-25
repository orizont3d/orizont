import type { FxFamily, FxParam } from '../core/fx-families';
import { LIGHTS_ON } from './lights-on';
import { LIGHT_MAP } from './light-map';
import { PRESSED_ZONE } from './pressed-zone';
import { CONTACT_SHADOW } from './contact-shadow';
import { BOKEH } from './bokeh';
import { FILM_LENS } from './film-lens';
import { NEON_STREETS } from './neon-streets';
import { BOUNCE } from './bounce';
import { FAR_FOCUS } from './far-focus';
import { TITLE_PASS } from './title-pass';
import { LAMP_SKY } from './lamp-sky';
import { SHAPE_REVEAL } from './shape-reveal';
import { ROOMS } from './rooms';

const n = (path: string, label: string, min: number, max: number, step: number): FxParam => ({ path, label, kind: 'number', min, max, step });
const sel = (path: string, label: string, options: string[]): FxParam => ({ path, label, kind: 'select', options });
const txt = (path: string, label: string): FxParam => ({ path, label, kind: 'text' });
const c = (path: string, label: string): FxParam => ({ path, label, kind: 'color' });
const b = (path: string, label: string): FxParam => ({ path, label, kind: 'boolean' });

export const LOOK_FX = {
  // The windows coming on one by one through the blue hour (fx/lights-on.ts), a model.
  lightsOn: { ...LIGHTS_ON },
  // The mapped lamps' pools seen from above, blended with MAX (fx/light-map.ts), OSM lamps (A).
  lightMap: { ...LIGHT_MAP },
  // The zone pressed into (or raised out of) the landscape by the real sun (fx/pressed-zone.ts), a drawing.
  pressedZone: { ...PRESSED_ZONE },
  //  (the AO part): a soft dark band at the foot of every building (fx/contact-shadow.ts), a drawing.
  contactShadow: { ...CONTACT_SHADOW },
  // #71 / #153: the mapped lamps out of focus as hexagonal bokeh (fx/bokeh.ts), a lens drawing.
  bokeh: { ...BOKEH },
  // Chromatic fringe towards the edges + film grain on the map itself (fx/film-lens.ts), a look.
  filmLens: { ...FILM_LENS },
  //  (the halo): the streets glowing at dusk under the basemap's roads (fx/neon-streets.ts), a drawing.
  neonStreets: { ...NEON_STREETS },
  // #169: the warm light bounced onto the walls' feet at night (fx/bounce.ts), a drawing.
  bounce: { ...BOUNCE },
  // The background's depth of field tied to the tilt (fx/far-focus.ts), a look.
  farFocus: { ...FAR_FOCUS },
  // The title passing from the city to one place, on the clip's clock (fx/title-pass.ts).
  titlePass: { ...TITLE_PASS },
  // The lamps as a star chart joined into asterisms (fx/lamp-sky.ts), OSM lamps, a drawing.
  lampSky: { ...LAMP_SKY },
  // A step revealed through a zone's own outline growing, on the clip's clock (fx/shape-reveal.ts).
  shapeReveal: { ...SHAPE_REVEAL },
  // #179: rooms behind the lit windows, interior mapping (fx/rooms.ts + WINDOW_FRAG), a drawing.
  rooms: { ...ROOMS },
};

export const LOOK_FAMILIES: FxFamily[] = [
  { id: 'lightsOn', label: 'Windows coming on', params: [b('fx.lightsOn.enabled', 'on'), n('fx.lightsOn.seconds', 'seconds to the hour\'s share', 1, 20, 0.5), n('fx.lightsOn.from', 'share at the start', 0, 1, 0.05), n('fx.lightsOn.delay', 'delay (s)', 0, 5, 0.1)] },
  { id: 'lightMap', label: 'Light map of the mapped lamps, MAX blend', params: [b('fx.lightMap.enabled', 'on'), n('fx.lightMap.radius', 'pool radius (m)', 4, 40, 1), n('fx.lightMap.gain', 'brightness', 0, 1, 0.05), b('fx.lightMap.roadLamps', 'road lamps on MAX too')] },
  { id: 'pressedZone', label: 'Pressed / raised zone by the real sun', params: [b('fx.pressedZone.enabled', 'on'), txt('fx.pressedZone.src', 'zone GeoJSON (data path)'), sel('fx.pressedZone.mode', 'mode', ['pressed', 'raised']), n('fx.pressedZone.width', 'band width (m)', 2, 40, 1), n('fx.pressedZone.strength', 'strength', 0, 1, 0.05)] },
  { id: 'contactShadow', label: 'Contact shadow at the walls\' feet', params: [b('fx.contactShadow.enabled', 'on'), n('fx.contactShadow.width', 'width (m)', 1, 15, 0.5), n('fx.contactShadow.strength', 'darkness', 0, 1, 0.05), c('fx.contactShadow.color', 'colour')] },
  { id: 'bokeh', label: 'Bokeh of the lamps (#71, lens drawing)', params: [b('fx.bokeh.enabled', 'on'), n('fx.bokeh.aperture', 'aperture', 0, 0.3, 0.005), n('fx.bokeh.max', 'largest disc (share of h)', 0.01, 0.3, 0.005), n('fx.bokeh.minPx', 'in focus under (px)', 0, 40, 1), n('fx.bokeh.gain', 'brightness', 0, 1, 0.05), n('fx.bokeh.blades', 'blades (0 = round)', 0, 6, 6)] },
  { id: 'filmLens', label: 'Lens fringe and film grain', params: [b('fx.filmLens.enabled', 'on'), n('fx.filmLens.fringe', 'fringe at the corners', 0, 0.02, 0.0005), n('fx.filmLens.grain', 'grain', 0, 0.3, 0.01), n('fx.filmLens.grainFps', 'grain frames / s', 1, 30, 1)] },
  { id: 'neonStreets', label: 'Streets glowing at dusk', params: [b('fx.neonStreets.enabled', 'on'), c('fx.neonStreets.color', 'colour (empty = warm light)'), n('fx.neonStreets.width', 'halo width on a main road (m)', 4, 80, 1), n('fx.neonStreets.gain', 'opacity at night', 0, 1, 0.02)] },
  { id: 'bounce', label: 'Warm bounce on the walls\' feet (#169)', params: [b('fx.bounce.enabled', 'on'), n('fx.bounce.strength', 'strength at the foot', 0, 1, 0.02), n('fx.bounce.band', 'fall-off height (m)', 2, 40, 0.5), c('fx.bounce.color', 'colour (empty = warm light)')] },
  { id: 'farFocus', label: 'Soft far city with the tilt', params: [b('fx.farFocus.enabled', 'on'), n('fx.farFocus.focusY', 'sharp line (share from the bottom)', 0, 1, 0.01), n('fx.farFocus.blur', 'blur at the top', 0, 0.03, 0.0005), n('fx.farFocus.fromPitch', 'from pitch', 0, 85, 1), n('fx.farFocus.toPitch', 'full at pitch', 0, 85, 1)] },
  { id: 'titlePass', label: 'Passing title between steps', params: [b('fx.titlePass.enabled', 'on'), txt('fx.titlePass.text', 'text'), n('fx.titlePass.track', 'tracking at the start (em)', 0, 1.5, 0.05), n('fx.titlePass.size', 'cap height (share of h)', 0.02, 0.2, 0.005)] },
  { id: 'lampSky', label: 'Lamps as a star chart', params: [b('fx.lampSky.enabled', 'on'), n('fx.lampSky.link', 'longest link (m)', 10, 300, 5), c('fx.lampSky.star', 'stars'), c('fx.lampSky.line', 'lines'), n('fx.lampSky.opacity', 'line opacity', 0, 1, 0.05)] },
  { id: 'shapeReveal', label: 'Reveal through a shape', params: [b('fx.shapeReveal.enabled', 'on'), txt('fx.shapeReveal.src', 'shape GeoJSON (data path)'), n('fx.shapeReveal.grow', 'scale when open', 2, 100, 1), c('fx.shapeReveal.color', 'veil'), n('fx.shapeReveal.opacity', 'veil opacity', 0, 1, 0.02)] },
  { id: 'rooms', label: 'Rooms behind the lit windows (#179)', params: [b('fx.rooms.enabled', 'on'), n('fx.rooms.depth', 'room depth (m)', 1, 12, 0.5), n('fx.rooms.mix', 'shading', 0, 1, 0.05)] },
];
