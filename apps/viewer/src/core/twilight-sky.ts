// The twilight sky from the real sun: the colours at the horizon and overhead follow the sun's depth below the
// horizon through the three twilights (civil to 6 degrees, nautical to 12, astronomical to 18), interpolated between
// anchor colours per depth, teal-blue at the horizon over a deeper blue at civil twilight. The phase is the real
// sun's; the anchor colours are a drawing of it.
import { parseHex } from './color';

const ANCHORS: { depth: number; horizon: string; zenith: string }[] = [
  { depth: 0, horizon: '#5b7682', zenith: '#24476b' },
  { depth: 3, horizon: '#2d4954', zenith: '#16334d' },
  { depth: 6, horizon: '#1d3340', zenith: '#0f243a' },
  { depth: 12, horizon: '#0f1b26', zenith: '#08121e' },
  { depth: 18, horizon: '#060a10', zenith: '#03060b' },
];

export type Twilight = 'day' | 'civil' | 'nautical' | 'astronomical' | 'night';
export function twilightOf(altitude: number): Twilight {
  if (altitude >= 0) return 'day';
  if (altitude >= -6) return 'civil';
  if (altitude >= -12) return 'nautical';
  if (altitude >= -18) return 'astronomical';
  return 'night';
}

const mix = (a: string, b: string, t: number) => {
  const x = parseHex(a)!, y = parseHex(b)!;
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

/** The horizon and zenith colours at this solar altitude (degrees); null in daylight. */
export function twilightSky(altitude: number): { horizon: string; zenith: string } | null {
  if (altitude >= 0) return null;
  const d = Math.min(18, -altitude);
  let i = 1;
  while (i < ANCHORS.length - 1 && ANCHORS[i].depth < d) i++;
  const a = ANCHORS[i - 1], b = ANCHORS[i], t = (d - a.depth) / (b.depth - a.depth);
  return { horizon: mix(a.horizon, b.horizon, t), zenith: mix(a.zenith, b.zenith, t) };
}

// The day side of the same sky, for fx.twilightSky 'full'. Anchors by solar altitude, read off
// a Preetham / Rayleigh daylight sky at a clear turbidity (three r186 examples/jsm/objects/Sky.js, MIT, as the shape:
// a deep zenith over a pale, warmer horizon, the horizon turning amber within a few degrees of sunset); the colours are
// a drawing of it, not a measurement. `fog` is the aerial haze the distance melts into: the horizon a little greyer.
const DAY_ANCHORS: { alt: number; horizon: string; zenith: string; fog: string }[] = [
  // The low anchors deeper and warmer, the zenith a
  // dusty violet-blue (Rayleigh at a long path), so the warmth reads up the sky, not as a thin rim.
  { alt: 0, horizon: '#f08a45', zenith: '#5d6f9e', fog: '#e49a62' },
  { alt: 3, horizon: '#f39d55', zenith: '#6479a8', fog: '#e8aa74' },
  { alt: 6, horizon: '#f2b878', zenith: '#6886b8', fog: '#e2bf98' },
  { alt: 10, horizon: '#e8d3b4', zenith: '#6a93c8', fog: '#d8d0c2' },
  { alt: 15, horizon: '#d7e3ec', zenith: '#5a8cc8', fog: '#cdd8df' },
  { alt: 30, horizon: '#cfe0ee', zenith: '#4479be', fog: '#c6d5e0' },
  { alt: 60, horizon: '#cadff0', zenith: '#3a6fb8', fog: '#c2d3e1' },
]

/** The day sky's horizon, zenith and haze at this solar altitude (degrees, 0 and above). */
export function daySky(altitude: number): { horizon: string; zenith: string; fog: string } {
  const a = Math.max(0, Math.min(60, altitude));
  let i = 1;
  while (i < DAY_ANCHORS.length - 1 && DAY_ANCHORS[i].alt < a) i++;
  const p = DAY_ANCHORS[i - 1], q = DAY_ANCHORS[i], t = Math.min(1, Math.max(0, (a - p.alt) / (q.alt - p.alt)));
  return { horizon: mix(p.horizon, q.horizon, t), zenith: mix(p.zenith, q.zenith, t), fog: mix(p.fog, q.fog, t) };
}
