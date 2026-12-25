// What the sky holds at a moment: the Moon's lit share and the planets above a place's horizon.
// The text alternative to the globe and its sky, so the moment can be read without seeing it. Pure, tested.
import { gmst, moonEquatorial } from '../three/globe-math';
import { equatorial, PLANETS, separation, type SkyPlanet } from '../three/planets';

const RAD = Math.PI / 180;

/** Altitude above the horizon (degrees) of a sky position seen from a place. */
export function altitude(raHours: number, decDeg: number, lng: number, lat: number, date: Date): number {
  const hourAngle = (gmst(date) + lng - raHours * 15) * RAD;
  const phi = lat * RAD, dec = decDeg * RAD;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hourAngle)) / RAD;
}

/** Share of the Moon's disc that is lit (0 new .. 1 full), from its angle to the Sun. */
export function moonLit(date: Date): number {
  const m = moonEquatorial(date);
  const elongation = separation(m, equatorial('sun', date)) * RAD;
  return (1 - Math.cos(elongation)) / 2;
}

export interface SkyMoment {
  moonLit: number;
  sunAltitude: number;
  /** Planets above the horizon, brightest kinds first. */
  planets: SkyPlanet[];
  moonUp: boolean;
}

export function skyAt(lng: number, lat: number, date: Date): SkyMoment {
  const sun = equatorial('sun', date);
  const moon = moonEquatorial(date);
  const order: SkyPlanet[] = ['venus', 'jupiter', 'mars', 'saturn', 'mercury', 'uranus', 'neptune'];
  return {
    moonLit: moonLit(date),
    sunAltitude: altitude(sun.ra, sun.dec, lng, lat, date),
    planets: order.filter((id) => PLANETS.includes(id) && altitude(equatorial(id, date).ra, equatorial(id, date).dec, lng, lat, date) > 0),
    moonUp: altitude(moon.ra, moon.dec, lng, lat, date) > 0,
  };
}
