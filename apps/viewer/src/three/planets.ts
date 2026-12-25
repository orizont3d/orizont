// The planets in the sky: heliocentric positions from the Keplerian elements and their rates per century in
// JPL's "Approximate Positions of the Planets" (E. M. Standish, table 1, valid 1800-2050, public), then geocentric
// right ascension and declination. A few arcminutes of error over the table's range: enough for a sky and a solar
// system view, not for an ephemeris. The idea of a solar system drawn from elements, after Atlas of Space.

export type PlanetId = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

// a (au), e, I, L, long. perihelion, long. node (degrees); then the rates per Julian century.
const ELEMENTS: Record<PlanetId, [number[], number[]]> = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0]],
  mars: [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};

export type SkyPlanet = Exclude<PlanetId, 'earth'>;
export const PLANETS: SkyPlanet[] = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

const RAD = Math.PI / 180;
const OBLIQUITY = 23.43928 * RAD;
/** Julian centuries since J2000.0. */
const centuries = (date: Date) => (date.getTime() / 86400000 - 10957.5) / 36525;

/** Heliocentric ecliptic position (J2000 ecliptic and equinox), in au. */
export function heliocentric(id: PlanetId, date: Date): [number, number, number] {
  const T = centuries(date);
  const [base, rate] = ELEMENTS[id];
  const [a, e, I, L, peri, node] = base.map((v, k) => v + rate[k] * T);
  const w = (peri - node) * RAD, O = node * RAD, i = I * RAD;
  let M = ((L - peri) % 360 + 540) % 360 - 180;
  M *= RAD;
  // Kepler's equation by Newton-Raphson.
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 12; k++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i);
  return [
    (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp,
    (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp,
    sw * si * xp + cw * si * yp,
  ];
}

/** Geocentric right ascension (hours), declination (degrees) and distance (au) of a planet, or of the Sun. */
export function equatorial(id: PlanetId | 'sun', date: Date): { ra: number; dec: number; dist: number } {
  const earth = heliocentric('earth', date);
  const p = id === 'sun' ? [0, 0, 0] : heliocentric(id, date);
  const x = p[0] - earth[0], y = p[1] - earth[1], z = p[2] - earth[2];
  const ye = y * Math.cos(OBLIQUITY) - z * Math.sin(OBLIQUITY);
  const ze = y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY);
  const dist = Math.hypot(x, ye, ze);
  const ra = ((Math.atan2(ye, x) / RAD / 15) % 24 + 24) % 24;
  return { ra, dec: Math.asin(ze / dist) / RAD, dist };
}

/** Angle between two sky directions, degrees. */
export function separation(a: { ra: number; dec: number }, b: { ra: number; dec: number }): number {
  const d1 = a.dec * RAD, d2 = b.dec * RAD, dra = (a.ra - b.ra) * 15 * RAD;
  return Math.acos(Math.min(1, Math.sin(d1) * Math.sin(d2) + Math.cos(d1) * Math.cos(d2) * Math.cos(dra))) / RAD;
}

/** How a planet looks on the sky layer: colour and a size that follows its usual brightness. */
export const LOOK: Record<SkyPlanet, { color: string; size: number; name: { ro: string; en: string } }> = {
  mercury: { color: '#d8cfc4', size: 4, name: { ro: 'Mercur', en: 'Mercury' } },
  venus: { color: '#fff4dc', size: 7.5, name: { ro: 'Venus', en: 'Venus' } },
  mars: { color: '#ff9a6a', size: 5, name: { ro: 'Marte', en: 'Mars' } },
  jupiter: { color: '#ffe9c4', size: 6.5, name: { ro: 'Jupiter', en: 'Jupiter' } },
  saturn: { color: '#f2dca0', size: 5, name: { ro: 'Saturn', en: 'Saturn' } },
  uranus: { color: '#b8f0f0', size: 2.6, name: { ro: 'Uranus', en: 'Uranus' } },
  neptune: { color: '#8fb4ff', size: 2.4, name: { ro: 'Neptun', en: 'Neptune' } },
};
