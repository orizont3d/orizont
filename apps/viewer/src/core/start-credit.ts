// The start page's credits: only what the start globe shows now, the start globe scene. The day and night textures
// are Solar System Scope's (CC BY 4.0, from NASA's Blue Marble; checked against their files, public/textures/
// CREDITS.md). The sky is NASA's Deep Star Maps. The old clouds' texture (clouds.png) has no confirmed source, so the
// public build never draws or asks for it.
import { PUBLIC } from './public-build';
import { SKY_CREDIT } from './star-credit';
import { earthTex, type EarthTex } from './earth-textures';

/** The NASA clouds' source (public/textures/CREDITS.md: clouds-nasa.png). */
export const CLOUDS_CREDIT = {
  text: 'NASA Blue Marble clouds (Reto Stockli, NASA Goddard Space Flight Center)',
  license: 'NASA imagery, public',
  url: 'https://visibleearth.nasa.gov/images/57747',
} as const;

export const nasaCloudsDrawn = (tex: EarthTex = earthTex(), isPublic: boolean = PUBLIC): boolean => startCloudsOn(isPublic, tex) && tex === 'nasa';

export const startCredit = (lang: 'ro' | 'en', clouds: boolean = nasaCloudsDrawn()) => lang === 'ro'
  ? `Pământul, ziua și noaptea: Solar System Scope (solarsystemscope.com), CC BY 4.0, pe baza imaginilor NASA Blue Marble. Cerul: ${SKY_CREDIT.text}.${clouds ? ' Norii: NASA Blue Marble.' : ''}`
  : `Earth day and night: Solar System Scope (solarsystemscope.com), CC BY 4.0, based on NASA Blue Marble imagery. The sky: ${SKY_CREDIT.text}.${clouds ? ' The clouds: NASA Blue Marble.' : ''}`;

export const startCreditClip = (lang: 'ro' | 'en') => lang === 'ro'
  ? `Pamantul, ziua si noaptea: Solar System Scope (solarsystemscope.com), CC BY 4.0, pe baza imaginilor NASA Blue Marble. Cerul: ${SKY_CREDIT.text}.`
  : startCredit('en', false);

/** L4: the start panel's one line (the full credit stays in the globe's corner, and every source is on the about page's
 *  credits list, START_CREDITS). */
export const startCreditShort = (lang: 'ro' | 'en') => lang === 'ro'
  ? 'Globul: Solar System Scope (CC BY 4.0), NASA. Cerul: NASA SVS.'
  : 'Globe: Solar System Scope (CC BY 4.0), NASA. Sky: NASA SVS.';

/** The start globe's sources, for the about page's credits list (where the start panel's "Sources" link leads). */
export const START_CREDITS: readonly { text: string; license: string; url: string; tier: 'A' }[] = [
  { text: 'Solar System Scope, Earth Day Map and Earth Night Map (based on NASA Blue Marble)', license: 'CC BY 4.0', url: 'https://www.solarsystemscope.com/textures/', tier: 'A' },
  { text: SKY_CREDIT.text, license: SKY_CREDIT.license, url: SKY_CREDIT.url, tier: 'A' },
  { text: CLOUDS_CREDIT.text, license: CLOUDS_CREDIT.license, url: CLOUDS_CREDIT.url, tier: 'A' },
];

export function startCloudsOn(isPublic: boolean = PUBLIC, tex: EarthTex = earthTex()): boolean { return !isPublic || tex === 'nasa'; }
