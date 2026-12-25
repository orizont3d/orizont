// What lights the map, said in words (finish F15): where the real sun is (degrees above the horizon, the azimuth and
// its compass word) and whether the map's light follows it or is a fixed one. The fixed lights are those of
// map/atmosphere.ts (the night's light from 210 degrees, 35 above the ground) and map/terrain-look.ts (the night's
// relief lit from 315); keep them in step.
import type { Lang } from './types';

export const NIGHT_LIGHT = { azimuth: 210, altitude: 35 };
export const NIGHT_RELIEF = 315;

const DIRS = { ro: ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
const FROM = {
  ro: ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-vest', 'vest', 'nord-vest'],
  en: ['the north', 'the north-east', 'the east', 'the south-east', 'the south', 'the south-west', 'the west', 'the north-west'],
};
const sector = (az: number) => Math.round((((az % 360) + 360) % 360) / 45) % 8;

/** The compass word of an azimuth (degrees from north, clockwise), eight sectors. */
export const compassWord = (az: number, lang: Lang) => DIRS[lang][sector(az)];

/**
 * Two sentences: the sun's place, and the map's light. `overcast`: the theme flattens the light under a real overcast
 * sky; `multiRelief`: the relief is lit from several directions (no single fixed one to name).
 */
export function lightNote(altitude: number, azimuth: number, lang: Lang, opts: { overcast?: boolean; multiRelief?: boolean } = {}): { sun: string; light: string } {
  const alt = Math.round(altitude), az = Math.round((((azimuth % 360) + 360) % 360));
  const word = compassWord(az, lang);
  const up = altitude > 0;
  const sun = lang === 'ro'
    ? (up ? `Soarele la ${alt}° deasupra orizontului, azimut ${az}° (${word}).` : `Soarele la ${Math.abs(alt)}° sub orizont, azimut ${az}° (${word}).`)
    : (up ? `The sun ${alt}° above the horizon, azimuth ${az}° (${word}).` : `The sun ${Math.abs(alt)}° below the horizon, azimuth ${az}° (${word}).`);
  const nightFrom = FROM[lang][sector(NIGHT_LIGHT.azimuth)], reliefFrom = FROM[lang][sector(NIGHT_RELIEF)];
  let light: string;
  if (up) {
    light = lang === 'ro' ? 'Lumina hărții urmează soarele real al orei.' : "The map's light follows the hour's real sun.";
    if (opts.overcast) light += lang === 'ro' ? ' Sub un cer real acoperit devine plată, de sus.' : ' Under a real overcast sky it turns flat, from above.';
  } else {
    light = lang === 'ro'
      ? `Lumina fixă a hărții noaptea: orașul și luna, dinspre ${nightFrom} (${NIGHT_LIGHT.azimuth}°), la ${NIGHT_LIGHT.altitude}° deasupra${opts.multiRelief ? '' : `; relieful, dinspre ${reliefFrom}`}.`
      : `The map's fixed night light: the city and the moon, from ${nightFrom} (${NIGHT_LIGHT.azimuth}°), ${NIGHT_LIGHT.altitude}° up${opts.multiRelief ? '' : `; the relief, from ${reliefFrom}`}.`;
  }
  return { sun, light };
}
