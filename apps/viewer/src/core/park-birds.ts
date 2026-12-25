// A small flock arriving over the new park as its green completes (core/park-grow.ts `hero` from `arrive`), coming
// in from the west and circling low over the footprint, each bird on its own orbit with a wing beat. A closed form,
// not a simulation, so a frame is a function of the time alone and the export draws it twice the same. Illustrative:
// the birds, their number and their flight are not data (near the city's waters GBIF's most observed bird is the
// mallard; the note says that, nothing more). Pure.
import { clamp01, rnd, smooth } from './park-fx-common';

export interface ParkBirdsLook { enabled: boolean; count: number; /** Orbit radius (m) and height band (m). */ radius: number; low: number; high: number; /** Angular speed (rad/s). */ speed: number; size: number; color: string; /** The hero stage they start arriving at. */ arrive: number; flapHz: number }
export const PARK_BIRDS: ParkBirdsLook = { enabled: false, count: 26, radius: 90, low: 22, high: 48, speed: 0.22, size: 3.4, color: '#1b2029', arrive: 0.55, flapHz: 3 };

/** Bird i at time t and stage `hero`: x, y (m from the park's centre), z (m over the ground), its size factor (the
 *  wing beat seen from above), or null before it arrives. */
export function birdAt(i: number, t: number, hero: number, look: Omit<ParkBirdsLook, 'enabled' | 'color' | 'count'>): { x: number; y: number; z: number; beat: number } | null {
  const delay = rnd(i + 1, 1) * 0.25;
  const u = clamp01((hero - look.arrive - delay) / Math.max(0.05, 1 - look.arrive - 0.25));
  if (hero < look.arrive + delay) return null;
  const dir = rnd(i + 1, 2) < 0.5 ? 1 : -1;
  const a = dir * t * look.speed * (0.8 + 0.4 * rnd(i + 1, 3)) + rnd(i + 1, 4) * 6.283;
  const r = look.radius * (0.55 + 0.6 * rnd(i + 1, 5)) + Math.sin(t * 0.4 + i) * 8;
  const z = look.low + (look.high - look.low) * rnd(i + 1, 6) + Math.sin(t * 0.7 + i * 1.7) * 3;
  const e = smooth(u);
  // From the west, 700 m out and higher, into the circle.
  const x = (Math.cos(a) * r) * e + (-700 - 200 * rnd(i + 1, 7)) * (1 - e), y = (Math.sin(a) * r) * e + (rnd(i + 1, 8) - 0.5) * 300 * (1 - e);
  return { x, y, z: z + 60 * (1 - e), beat: 0.75 + 0.25 * Math.abs(Math.sin(t * look.flapHz * Math.PI + i)) };
}

export const parkBirdsNote = (lang: 'en' | 'ro') => lang === 'ro'
  ? 'Păsările sunt ilustrative (nici numărul, nici zborul nu sunt date); lângă apele orașului, cea mai observată pasăre în GBIF e rața mare.'
  : 'The birds are illustrative (neither their number nor their flight is data); near the city\'s waters the most observed bird in GBIF is the mallard.';
