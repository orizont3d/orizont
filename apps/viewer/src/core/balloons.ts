// Hot air balloons released by a click. Decoration, never data: nothing about a balloon reads a source. The flight
// is a pure function of the time (the same in every export); with reduced motion a balloon simply stands over its
// place for a while, then is gone.

export interface BalloonsLook {
  enabled: boolean;
  /** The most balloons in the air at once (the oldest leaves first). */
  max: number;
  /** The envelope's height in meters. */
  size: number;
  /** Meters per second up. */
  rise: number;
  /** Meters above the launch where a balloon has faded out. */
  ceiling: number;
  /** Meters of slow side to side drift. */
  sway: number;
  /** The number of gores (stripes) round the envelope. */
  stripes: number;
  /** The two stripe colors; empty = a pair from the fixed list, by the balloon's own number. */
  colorA: string;
  colorB: string;
  /** Balloons let go by themselves around the view's center when the look turns on (a clip has no clicks); 0 = none. */
  release: number;
  /** Meters around the center for those. */
  releaseRadius: number;
}

export const BALLOONS: BalloonsLook = { enabled: false, max: 24, size: 22, rise: 3, ceiling: 220, sway: 4, stripes: 8, colorA: '', colorB: '', release: 0, releaseRadius: 350 };

/** Stripe pairs for the balloons that are given no color: saturated on white or on a dark tone, none of them a
 *  palette of the data. */
export const BALLOON_PAIRS: [string, string][] = [['#e4572e', '#fff6e5'], ['#17a398', '#fff6e5'], ['#f3a712', '#2e294e'], ['#3066be', '#fff6e5'], ['#c1297a', '#ffd9a0'], ['#6ba292', '#2e294e']];

export interface Balloon { x: number; y: number; z0: number; t0: number; seed: number }
export interface BalloonState { x: number; y: number; z: number; scale: number; alpha: number }

/** Seconds a balloon stands still over its place with reduced motion. */
export const STILL_SECONDS = 8;

const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** Seconds from the launch to the ceiling (the rise eases in over its first two seconds). */
export const flightSeconds = (look: Pick<BalloonsLook, 'rise' | 'ceiling'>): number => look.ceiling / Math.max(0.1, look.rise) + 1;

/** A balloon at time `t` (seconds, the animation's clock), or null before its launch and after its flight. */
export function balloonAt(b: Balloon, t: number, look: BalloonsLook, reducedMotion: boolean): BalloonState | null {
  const age = t - b.t0;
  if (age < 0) return null;
  if (reducedMotion) return age > STILL_SECONDS ? null : { x: b.x, y: b.y, z: b.z0 + look.size * 1.5, scale: 1, alpha: 1 };
  // Height: v(t) eases from 0 to `rise` over two seconds, then holds (the integral, so there is no jump).
  const climb = look.rise * (age < 2 ? (age * age) / 4 : age - 1);
  if (climb >= look.ceiling) return null;
  const drift = Math.min(1, age / 4) * look.sway;
  const phase = b.seed * Math.PI * 2;
  return {
    x: b.x + Math.sin(age * 0.5 + phase) * drift, y: b.y + Math.cos(age * 0.37 + phase * 1.7) * drift * 0.6, z: b.z0 + climb,
    scale: 0.25 + 0.75 * smooth(age / 0.6), alpha: 1 - smooth((climb - look.ceiling * 0.8) / (look.ceiling * 0.2)),
  };
}

/** The balloons drawn at `t`: those in flight, the newest `max` of them (so the count never passes the budget). */
export function liveBalloons(list: Balloon[], t: number, look: BalloonsLook, reducedMotion: boolean): { b: Balloon; s: BalloonState }[] {
  const out: { b: Balloon; s: BalloonState }[] = [];
  for (const b of list) { const s = balloonAt(b, t, look, reducedMotion); if (s) out.push({ b, s }); }
  const max = Math.max(0, Math.floor(look.max));
  return out.length > max ? out.slice(out.length - max) : out;
}

/** The launches still worth keeping at `t` (not yet over), the newest `max`: the list never grows without end. */
export function pruneBalloons(list: Balloon[], t: number, look: BalloonsLook, reducedMotion: boolean): Balloon[] {
  const end = reducedMotion ? STILL_SECONDS : flightSeconds(look);
  const keep = list.filter((b) => t - b.t0 <= end);
  const max = Math.max(0, Math.floor(look.max));
  return keep.length > max ? keep.slice(keep.length - max) : keep;
}

/** A stable number in [0, 1) from an integer. */
export const seedOfIndex = (i: number): number => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Where and when the balloons of a release start: a sunflower around the center, one every 0.7 s (all at once with
 *  reduced motion), the same every time. */
export function releasePlaces(n: number, radius: number, t0: number, reducedMotion: boolean): { x: number; y: number; t0: number; seed: number }[] {
  const out: { x: number; y: number; t0: number; seed: number }[] = [];
  const count = Math.max(0, Math.floor(n));
  for (let i = 0; i < count; i++) {
    const r = radius * Math.sqrt((i + 0.5) / count), a = i * 2.39996323;
    out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, t0: t0 + (reducedMotion ? 0 : i * 0.7), seed: seedOfIndex(i + 1) });
  }
  return out;
}

/** The stripe colors of a balloon: the look's own pair, or one of the fixed pairs by its seed. */
export function balloonColors(seed: number, look: Pick<BalloonsLook, 'colorA' | 'colorB'>): [string, string] {
  const pair = BALLOON_PAIRS[Math.min(BALLOON_PAIRS.length - 1, Math.floor(seed * BALLOON_PAIRS.length))];
  return [look.colorA || pair[0], look.colorB || pair[1]];
}

/**
 * The envelope's profile for a lathe: `n + 1` points [radius, height] from the mouth (height 0) to the crown
 * (height 1), a teardrop: widest at about two thirds of the way up (radius 0.42), an open mouth of 0.07, closed at
 * the crown.
 */
export function envelopeProfile(n = 24): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = 0.42 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.6)), 0.75);
    out.push([i === n ? 0 : Math.max(0.07, r), t]);
  }
  return out;
}

/** The text of the keyboard's button and of what it announces. */
export function balloonTexts(lang: 'ro' | 'en') {
  return lang === 'ro'
    ? { button: 'Lansează un balon', hint: 'Lansează un balon cu aer cald deasupra centrului hărții (decor, nu date)', said: (n: number) => `Balon lansat deasupra centrului hărții. ${n} în aer.` }
    : { button: 'Release a balloon', hint: 'Release a hot air balloon over the center of the map (decoration, not data)', said: (n: number) => `Balloon released over the center of the map. ${n} in the air.` };
}
