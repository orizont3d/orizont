// Pure: which names show at a moment is a function of the place, the clock and the look, so Play and the export agree,
// and the same list is the text alternative under the map (ui/GroundSkyBar.tsx). The names are the IAU's (WGSN proper
// names, the constellations' Latin names), the same in English and Romanian. The positions drawn are the catalogue's
// own (stars.bin, HYG): a name whose star is not found there gets no label.
import { altitudeOf, horizon, limitingMagnitude, lst, visibleMagnitude, type V3 } from '../three/sky-dome';
import type { Lang } from './types';

export interface SkyLabelsLook {
  enabled: boolean;
  /** At most this many star names and constellation names at once. */
  stars: number;
  constellations: number;
  /** Names only for stars at least this bright (and never fainter than the place's own limit). */
  maxMagnitude: number;
  /** Nothing named under this altitude (degrees): the names stay in the sky, off the horizon, the relief and the map. */
  minAltitude: number;
  /** Two names are at least this far apart on the sky (degrees), the brighter one kept. */
  separation: number;
  /** The magnitude filter of the stars themselves: 0 = as many as the place's night light lets through; otherwise
   *  only the stars brighter than this (it can only take stars away, never show more than the place's sky has). */
  starCap: number;
}
export const SKY_LABELS: SkyLabelsLook = { enabled: false, stars: 8, constellations: 6, maxMagnitude: 2.1, minAltitude: 12, separation: 6, starCap: 0 };

/** The names' ink and halo: light on a dark outline, so a name reads on any sky from blue hour to night. */
export const LABEL_INK = '#eef4ff';
export const LABEL_HALO = '#070a12';
/** Text sizes in CSS px (stars, constellations) and the gap between a star and its name. */
export const LABEL_PX = { star: 13, constellation: 12, gap: 9 };

/** IAU proper names of bright stars, with a position (RA hours, Dec degrees, J2000) and magnitude good enough to FIND
 *  the star in the catalogue; the catalogue's own values are the ones used (matchNamedStars). */
export const NAMED_STARS: readonly { name: string; ra: number; dec: number; mag: number }[] = [
  { name: 'Sirius', ra: 6.7525, dec: -16.716, mag: -1.46 }, { name: 'Canopus', ra: 6.3992, dec: -52.696, mag: -0.74 },
  { name: 'Arcturus', ra: 14.261, dec: 19.182, mag: -0.05 }, { name: 'Vega', ra: 18.6156, dec: 38.784, mag: 0.03 },
  { name: 'Capella', ra: 5.2782, dec: 45.998, mag: 0.08 }, { name: 'Rigel', ra: 5.2423, dec: -8.202, mag: 0.13 },
  { name: 'Procyon', ra: 7.655, dec: 5.225, mag: 0.34 }, { name: 'Achernar', ra: 1.6286, dec: -57.237, mag: 0.46 },
  { name: 'Betelgeuse', ra: 5.9195, dec: 7.407, mag: 0.5 }, { name: 'Hadar', ra: 14.0637, dec: -60.373, mag: 0.61 },
  { name: 'Altair', ra: 19.8464, dec: 8.868, mag: 0.77 }, { name: 'Aldebaran', ra: 4.5987, dec: 16.509, mag: 0.85 },
  { name: 'Antares', ra: 16.4901, dec: -26.432, mag: 1.06 }, { name: 'Spica', ra: 13.4199, dec: -11.161, mag: 0.98 },
  { name: 'Pollux', ra: 7.7553, dec: 28.026, mag: 1.14 }, { name: 'Fomalhaut', ra: 22.9608, dec: -29.622, mag: 1.16 },
  { name: 'Deneb', ra: 20.6905, dec: 45.28, mag: 1.25 }, { name: 'Regulus', ra: 10.1395, dec: 11.967, mag: 1.35 },
  { name: 'Adhara', ra: 6.9771, dec: -28.972, mag: 1.5 }, { name: 'Castor', ra: 7.5767, dec: 31.888, mag: 1.58 },
  { name: 'Shaula', ra: 17.5601, dec: -37.104, mag: 1.62 }, { name: 'Bellatrix', ra: 5.4189, dec: 6.35, mag: 1.64 },
  { name: 'Elnath', ra: 5.4382, dec: 28.608, mag: 1.65 }, { name: 'Alnilam', ra: 5.6036, dec: -1.202, mag: 1.69 },
  { name: 'Alioth', ra: 12.9005, dec: 55.96, mag: 1.76 }, { name: 'Dubhe', ra: 11.0621, dec: 61.751, mag: 1.79 },
  { name: 'Mirfak', ra: 3.4054, dec: 49.861, mag: 1.79 }, { name: 'Alkaid', ra: 13.7923, dec: 49.313, mag: 1.85 },
  { name: 'Alhena', ra: 6.6285, dec: 16.399, mag: 1.93 }, { name: 'Polaris', ra: 2.5303, dec: 89.264, mag: 1.97 },
  { name: 'Alphard', ra: 9.4598, dec: -8.659, mag: 1.99 }, { name: 'Hamal', ra: 2.1196, dec: 23.462, mag: 2.01 },
  { name: 'Alpheratz', ra: 0.1398, dec: 29.09, mag: 2.06 }, { name: 'Mirach', ra: 1.1622, dec: 35.621, mag: 2.07 },
  { name: 'Kochab', ra: 14.8451, dec: 74.155, mag: 2.07 }, { name: 'Rasalhague', ra: 17.5822, dec: 12.56, mag: 2.08 },
  { name: 'Algol', ra: 3.1361, dec: 40.956, mag: 2.09 }, { name: 'Denebola', ra: 11.8177, dec: 14.572, mag: 2.14 },
  { name: 'Mizar', ra: 13.3988, dec: 54.925, mag: 2.23 }, { name: 'Schedar', ra: 0.6751, dec: 56.537, mag: 2.24 },
];

export interface StarCat { ra: ArrayLike<number>; dec: ArrayLike<number>; mag: ArrayLike<number>; count: number }
export interface SkyFigure { id: string; name: string; label: [number, number]; lines: [number, number][][] }
export interface SkyLabel { kind: 'star' | 'constellation'; name: string; /** Dome vector: x east, y up, z south. */ v: V3; altitude: number; azimuth: number; magnitude: number }

const RAD = Math.PI / 180;
/** Angle between two sky positions (RA hours, Dec degrees), degrees. */
export function skyAngle(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const c = Math.sin(dec1 * RAD) * Math.sin(dec2 * RAD) + Math.cos(dec1 * RAD) * Math.cos(dec2 * RAD) * Math.cos((ra1 - ra2) * 15 * RAD);
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
}
const between = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / RAD;

/** The brightest catalogue star within `within` degrees of a position, or -1. */
export function nearestStar(cat: StarCat, ra: number, dec: number, within: number): number {
  let best = -1;
  for (let i = 0; i < cat.count; i++) {
    if (Math.abs(cat.dec[i] - dec) > within) continue;
    if (skyAngle(cat.ra[i], cat.dec[i], ra, dec) > within) continue;
    if (best < 0 || cat.mag[i] < cat.mag[best]) best = i;
  }
  return best;
}

/** Each name with its star in the catalogue (index), found within 0.25 degrees and half a magnitude of the table's
 *  value; a name without such a star is left out (no label rather than a wrong one). */
export function matchNamedStars(cat: StarCat, table = NAMED_STARS): { name: string; index: number }[] {
  const out: { name: string; index: number }[] = [];
  for (const s of table) {
    const i = nearestStar(cat, s.ra, s.dec, 0.25);
    if (i >= 0 && Math.abs(cat.mag[i] - s.mag) <= 0.5) out.push({ name: s.name, index: i });
  }
  return out;
}

const named = new WeakMap<StarCat, { name: string; index: number }[]>();
const figureMag = new WeakMap<SkyFigure[], WeakMap<StarCat, number[]>>();
/** The magnitude of each figure's brightest star (its vertices are catalogue stars); Infinity when none is found. */
function brightestOf(figures: SkyFigure[], cat: StarCat): number[] {
  let per = figureMag.get(figures);
  if (!per) { per = new WeakMap(); figureMag.set(figures, per); }
  let mags = per.get(cat);
  if (!mags) {
    mags = figures.map((f) => {
      let m = Infinity;
      for (const line of f.lines) for (const [ra, dec] of line) { const i = nearestStar(cat, ra, dec, 0.1); if (i >= 0 && cat.mag[i] < m) m = cat.mag[i]; }
      return m;
    });
    per.set(cat, mags);
  }
  return mags;
}

/** The names on the sky of a place at a moment: the brightest named stars the place's light lets through, then the
 *  constellations more than half above the horizon whose brightest star shows, none under `minAltitude`, none closer
 *  than `separation` to a brighter name. In a fixed order (brightness, then name). */
export function skyLabelsFor(cat: StarCat | null, figures: SkyFigure[] | null, at: { when: Date; lng: number; lat: number; glow: number | null }, look: SkyLabelsLook = SKY_LABELS): SkyLabel[] {
  if (!look.enabled || !cat) return [];
  const L = lst(at.when, at.lng);
  const limit = Math.min(limitingMagnitude(at.glow), look.starCap > 0 ? look.starCap : Infinity);
  const azimuth = (v: V3) => ((Math.atan2(v[0], -v[2]) / RAD) + 360) % 360;
  const byLight = (a: SkyLabel, b: SkyLabel) => a.magnitude - b.magnitude || (a.name < b.name ? -1 : 1);
  let list = named.get(cat);
  if (!list) { list = matchNamedStars(cat); named.set(cat, list); }
  const stars: SkyLabel[] = [];
  for (const s of list) {
    const v = horizon(cat.ra[s.index], cat.dec[s.index], L, at.lat);
    const altitude = altitudeOf(v);
    if (altitude < look.minAltitude) continue;
    const magnitude = visibleMagnitude(cat.mag[s.index], altitude);
    if (magnitude > Math.min(limit, look.maxMagnitude)) continue;
    stars.push({ kind: 'star', name: s.name, v, altitude, azimuth: azimuth(v), magnitude });
  }
  const groups: SkyLabel[] = [];
  if (figures && look.constellations > 0) {
    const mags = brightestOf(figures, cat);
    figures.forEach((f, k) => {
      const v = horizon(f.label[0], f.label[1], L, at.lat);
      const altitude = altitudeOf(v);
      if (altitude < look.minAltitude) return;
      const magnitude = visibleMagnitude(mags[k], altitude);
      if (!(magnitude <= limit)) return;
      let up = 0, all = 0;
      for (const line of f.lines) for (const [ra, dec] of line) { all++; if (horizon(ra, dec, L, at.lat)[1] > 0) up++; }
      if (!all || up * 2 <= all) return;
      groups.push({ kind: 'constellation', name: f.name, v, altitude, azimuth: azimuth(v), magnitude });
    });
  }
  const kept: SkyLabel[] = [];
  const take = (from: SkyLabel[], max: number) => {
    let n = 0;
    for (const l of from.sort(byLight)) {
      if (n >= max) break;
      if (kept.some((k) => between(k.v, l.v) < look.separation)) continue;
      kept.push(l); n++;
    }
  };
  take(stars, Math.max(0, Math.floor(look.stars)));
  take(groups, Math.max(0, Math.floor(look.constellations)));
  return kept;
}

const POINTS: Record<Lang, string[]> = { en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], ro: ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'] };
/** The compass point of an azimuth (degrees from north, clockwise). */
export const compassPoint = (azimuth: number, lang: Lang): string => POINTS[lang][Math.round((((azimuth % 360) + 360) % 360) / 45) % 8];

/** The same names as a sentence, the text alternative of the labels: each star with its height and direction. */
export function skyLabelsLine(labels: SkyLabel[], lang: Lang): string {
  const ro = lang === 'ro';
  const stars = labels.filter((l) => l.kind === 'star'), groups = labels.filter((l) => l.kind === 'constellation');
  if (!stars.length && !groups.length) return ro ? 'Nicio stea cu nume peste orizont acum.' : 'No named star above the horizon now.';
  const s = stars.map((l) => `${l.name} (${Math.round(l.altitude)}° ${ro ? 'sus' : 'up'}, ${compassPoint(l.azimuth, lang)})`).join(', ');
  const g = groups.map((l) => `${l.name} (${compassPoint(l.azimuth, lang)})`).join(', ');
  const parts = [stars.length ? `${ro ? 'Stele numite acum pe cer' : 'Stars named in the sky now'}: ${s}` : '', groups.length ? `${ro ? 'constelații' : 'constellations'}: ${g}` : ''].filter(Boolean);
  return `${parts.join('; ')}.`;
}
