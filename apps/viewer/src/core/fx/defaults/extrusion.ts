import { HEIGHT_HUE } from '../../height-hue';

export const extrusion = () => ({ opacity: 0.92, verticalGradient: true, /** While the shader's volumes wait for tiles, 'native' shows the plain extrusions, 'mesh' keeps the volumes built so far (no flash of another look). */ fallback: 'native' as 'native' | 'mesh', mode: 'ramp' as 'ramp' | 'mono' | 'use' | 'grey' | 'hue', color: '', unknownColor: '', contactShadow: 0, contactWidth: 6, shader: false,
    /** Above 0, the buildings fade in between this zoom - 0.6 and
     *  this zoom (opacity by zoom: nothing reloads, the layers stay); 0 = always. */
    fromZoom: 0,
    /** Grey-blue glass on the tall buildings, illustrative: the buildings from `fromH`
     *  metres up in `color` instead of the height ramp (unknown heights keep their own colour). 0 = off. */
    glass: { fromH: 0, color: '#8da2b8' },
    /** Mode 'hue' = the height as a turning hue (core/height-hue.ts), with an optional glow at the
     *  buildings' foot in the same colors; unknown heights keep the unknown color and get no glow. */
    hue: { ...HEIGHT_HUE } });
