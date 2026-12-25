import { type Cam } from './step-at';
import { type Story, type StoryStep } from '../stories';
import { GLIDE, GLIDE_IN, GLIDE_OUT, glide } from '../ease';
import { stepEase } from '../motion-kit/step-ease';
import { ANTICIPATION, ANT_MAX, ANT_PAN, ANT_ZOOM, APEX_HOLD, BIG, MIN_HOLD, MIN_MOVE, OVERVIEW_RISE, REVERSAL_GAP, VISIBLE, directView, secondsAtCaps, shortTurn, visibleMove } from './direct-view';
import { CAMERA_CAPS, cameraDelta } from './camera-delta';
import { flyOf, viewOf, viewPitch } from '../view-mode';
import { stepCam } from './clip-story';
import { alongView } from '../along';
import { landsAt } from './windup-at';
import { alongPath } from '../camera-arc';

/** A flight planned: its legs (one, or two through the overview), the seconds each needs at capped speed, the
 *  anticipation's seconds and reach (a share of the first leg's progress), and the overview's hold. */
export interface Flight { legs: ((k: number, q?: number) => Cam)[]; needs: number[]; ant: number; eps: number; apex: boolean; ease: (x: number) => number; hold: number }
/** The flight's easing: the clip's GLIDE, unless the step asks for one of its own (linear, in, out, in-out). */
const flightEase = (st: StoryStep) => (!st.ease || st.ease === 'camera' || st.ease === 'cruise' ? GLIDE : stepEase(st));
export function planFlight(from: Cam, to: Cam, st: StoryStep, apex: Cam | null, still = false, before = 0): Flight {
  const ease = flightEase(st);
  const legs = apex ? [(k: number, q?: number) => directView(from, apex, k, q), (k: number, q?: number) => directView(apex, to, k, q)] : [(k: number, q?: number) => directView(from, to, k, q)];
  // A step may scale the caps for the flight INTO it (`flyCaps`, like `capsScale` for its own move)
  const kf = Math.max(1, (st as { flyCaps?: number }).flyCaps ?? 1);
  const needs = legs.map((leg) => secondsAtCaps((u) => leg(ease(u))) / kf);
  const hold = st.apexHold ?? APEX_HOLD;
  const moving = needs.reduce((x, y) => x + y, 0) + (apex ? hold : 0);
  // The counter-move's reach: 4 % of the first leg's zoom or slide at its start, whichever comes first.
  // A turn alone has none (the bearing never turns back); a move on an easing of the step's own (a linear drive) has
  // none unless asked.
  const d = cameraDelta(legs[0](0), legs[0](0.01)), zr = d.zoom / 0.01, pr = d.pan / 0.01;
  const eps = Math.min(zr > 1e-3 ? ANT_ZOOM / zr : Infinity, pr > 1 ? ANT_PAN / pr : Infinity);
  const asked = st.anticipate;
  // Only before a big move, and not right after a zoom the same way as the flight's (a stutter).
  const dz = to[2] - from[2], big = !!apex || Math.abs(dz) >= BIG.zoom || cameraDelta(from, to).pan >= BIG.pan;
  const stutter = before !== 0 && Math.abs(dz) >= VISIBLE.zoom && Math.sign(dz) === before;
  const auto = ease === GLIDE && big && !stutter && Math.max(moving, flyOf(st)) > ANTICIPATION.after ? ANTICIPATION.seconds : 0;
  const ant = still || asked === false || !Number.isFinite(eps) ? 0 : typeof asked === 'number' ? asked : auto;
  return { legs, needs, ant, eps: ant > 0 ? Math.min(ANT_MAX, eps) : 0, apex: !!apex, ease, hold };
}
/** The seconds a flight needs at capped speed: its anticipation, its legs (the first from its counter-move) and the
 *  overview's hold. */
export const flightSeconds = (f: Flight) => f.ant + f.needs[0] * (1 + f.eps) + (f.apex ? f.hold + f.needs[1] : 0);
/** The flight `x` seconds into its `F`: the counter-move, the legs at their share of the time, the overview held. */
export function flightAt(f: Flight, x: number, F: number): Cam {
  if (x < f.ant) return f.legs[0]((-f.eps * (1 - Math.cos((Math.PI * x) / f.ant))) / 2, 0);
  x -= f.ant;
  const n0 = f.needs[0] * (1 + f.eps), n1 = f.apex ? f.needs[1] : 0, N = n0 + n1;
  // The overview's hold takes what is left over the legs' needs, up to its hold (APEX_HOLD); the legs share the rest.
  const hold = f.apex ? Math.min(f.hold, Math.max(0, F - f.ant - N)) : 0;
  const L = Math.max(1e-3, F - f.ant - hold), T0 = N > 1e-6 ? (L * n0) / N : f.apex ? L / 2 : L;
  if (x < T0) { const e = f.ease(x / T0); return f.legs[0](-f.eps + (1 + f.eps) * e, e); }
  if (!f.apex) return f.legs[0](1);
  x -= T0;
  if (x < hold) return f.legs[0](1);
  return f.legs[1](f.ease(Math.min(1, (x - hold) / Math.max(1e-3, L - T0))));
}

/** The story's overview (its establishing shot): the widest framing among the clip's steps in the story's own place. */
const overviews = new WeakMap<Story, Cam | null>();
export function overviewOf(s: Story): Cam | null {
  if (overviews.has(s)) return overviews.get(s)!;
  let best: Cam | null = null;
  for (const st of s.steps) {
    if (st.clip === false || st.follow || (st.place && st.place !== s.place)) continue;
    const c = viewOfStep(st);
    if (!best || c[2] < best[2]) best = c;
  }
  overviews.set(s, best);
  return best;
}
/** The overview a flight from `from` to `to` holds on its way, or null for a direct move: only when the overview is
 *  OVERVIEW_RISE zoom levels above both ends (else it is barely higher: direct), and only when the step asks for the
 *  arc or the way through the overview, its hold included, is quicker than the direct slide at capped speed. Its
 *  bearing halfway between the two ends (the short way), so the turn goes on in one direction. */
export function chooseApex(ov: Cam | null, from: Cam, to: Cam, st: StoryStep): Cam | null {
  if (!ov || ov[2] > Math.min(from[2], to[2]) - OVERVIEW_RISE) return null;
  const apex: Cam = [ov[0], ov[1], ov[2], (from[3] + shortTurn(to[3] - from[3]) / 2 + 360) % 360, ov[4]];
  if (st.arc) return apex;
  return flightSeconds(planFlight(from, to, st, apex)) < flightSeconds(planFlight(from, to, st, null)) ? apex : null;
}
/** The view a step's camera holds when its flight lands (its own view; the hold not begun). */
export const startView = (s: Story, i: number): Cam => stepCam(s, i, 0, 0);
/** Where a step's camera is at its end (its hold played out). */
export const endView = (s: Story, i: number): Cam => stepCam(s, i, s.steps[i].duration, 0);
/** The seconds the flight from step a's end to step b needs at capped speed (through the overview `ov` when it is
 *  quicker). */
export const flightOf = (s: Story, a: number, b: number, ov = overviewOf(s)) => {
  const from = endView(s, a), to = startView(s, b), st = { ...s.steps[b], arc: undefined };
  return flightSeconds(planFlight(from, to, st, chooseApex(ov, from, to, st)));
};

/** The direction (+1 in, -1 out, 0 none) of the camera's last zoom before step i's flight, when it ended under
 *  REVERSAL_GAP seconds before the flight (step `p` the clip's step before i): the end of p's own move (its end hold is
 *  MIN_HOLD), or p's flight when p holds still for less than REVERSAL_GAP. */
export function zoomBefore(steps: StoryStep[], p: number, landP: number): number {
  const st = steps[p];
  if (!st) return 0;
  const own = finalView(st)[2] - viewOfStep(st)[2];
  if (ownMove(st) && Math.abs(own) >= 1e-3) return MIN_HOLD < REVERSAL_GAP ? Math.sign(own) : 0;
  if (p === 0 || st.duration - landP >= REVERSAL_GAP) return 0;
  const q = steps.slice(0, p).map((x, k) => (x.clip === false ? -1 : k)).filter((k) => k >= 0).pop();
  if (q === undefined) return 0;
  const dz = viewOfStep(st)[2] - finalView(steps[q])[2];
  return Math.abs(dz) >= VISIBLE.zoom ? Math.sign(dz) : 0;
}

/** A step's own view (its pitch under its 2D / 2.5D view). */
export const viewOfStep = (st: StoryStep): Cam => (st.view ? [st.cam[0], st.cam[1], st.cam[2], st.cam[3], viewPitch(viewOf(st), st.cam[4])] : st.cam);
/** Whether a step moves on its own after landing (an orbit, a crane, a push, a path), the followed car aside. */
export const ownMove = (st: StoryStep) => !st.follow && (!!st.path?.length || !!st.along || !!(st.hold && (st.hold.zoom || st.hold.bearing || st.hold.pitch)));
/** Where a step's own move ends, from its data alone. */
export function finalView(st: StoryStep): Cam {
  if (st.path?.length) return st.path[st.path.length - 1];
  if (st.along) return alongView(st, 1);
  const c = viewOfStep(st), h = st.hold;
  return h ? [c[0], c[1], c[2] + (h.zoom ?? 0), (c[3] + (h.bearing ?? 0) + 360) % 360, Math.min(85, Math.max(0, c[4] + (h.pitch ?? 0)))] : c;
}
/** Step j carries on the move of the step before it, without a key between: no flight, its own move starting where the
 *  one before ended. A step that asks for its still hold (`dwell`) starts on a key. */
/** Exported for the camera along a path (clip-story.ts): a carried-on side keeps its speed. */
export const carriesOn = (s: Story, j: number) => continues(s, j);
function continues(s: Story, j: number): boolean {
  const st = s.steps[j], prev = s.steps[j - 1];
  // A clip that opens on the globe (core/globe-opening.ts) flies into its first step's view and that
  // step carries the move on: no still, no ease-in (its `dwell` is the opening's length).
  if (j === 0) return !!st && (s as { clip?: { opening?: string } }).clip?.opening === 'globe' && ownMove(st);
  if (!st || !prev || st.fly !== 0 || st.hold?.dwell !== undefined || !ownMove(st) || !ownMove(prev)) return false;
  const a = viewOfStep(st), b = finalView(prev);
  return Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-3 && Math.abs(shortTurn(a[3] - b[3])) < 0.01 && Math.abs(a[4] - b[4]) < 0.01;
}
/** Where a step's own move runs, in seconds into the step: after the landing (`land`), the still hold (its `dwell`, at
 *  least MIN_HOLD for a key) and the anticipation; up to the still hold on the move's end (MIN_HOLD: the end of the
 *  move is a key too) and the wind-up. A step that carries on the move before it (`cin`), or whose move the next step
 *  carries on (`cout`), has no still hold on that side. */
export function spanOf(st: StoryStep, land: number, cin: boolean, cout: boolean) {
  const h = st.hold, own = ownMove(st);
  const dwell = own ? (cin ? h?.dwell ?? 0 : Math.max(MIN_HOLD, h?.dwell ?? 0)) : 0;
  const ant = own && !st.path?.length ? h?.anticipate ?? 0 : 0;
  const from = land + dwell + ant, to = st.duration - (h?.windup ?? 0) - (own && !cout ? Math.max(MIN_HOLD, h?.rest ?? 0) : 0);
  return { dwell, ant, from, to: Math.max(from, to), ease: glide(cin ? 0 : (h as { easeIn?: number } | undefined)?.easeIn ?? GLIDE_IN, cout ? 0 : GLIDE_OUT) };   // A step may shorten its move's ease-in (`hold.easeIn`, a share of the move), so the move shows from its start
}
export const spanAt = (s: Story, i: number) => spanOf(s.steps[i], landsAt(s, i), continues(s, i), continues(s, i + 1));
/** The least seconds a step needs after landing: still MIN_HOLD (and its wind-up), or its holds, its anticipation and
 *  its own move at capped speed (`move`; a cut may play the move in part, down to none, but never a line travelled:
 *  its ribbon has to reach the end). */
export function restLeast(st: StoryStep, move = true): number {
  const h = st.hold;
  // A twentieth of a second over the hold, so a frame-rate count never reads it under MIN_HOLD (a wind-up after it
  // moves slowly enough to count as held).
  if (!ownMove(st)) return MIN_HOLD + (h?.windup ? h.windup : 0.05);
  return Math.max(MIN_HOLD, h?.dwell ?? 0) + (h?.anticipate ?? 0) + (move || st.along ? holdNeeds(st) : 0) + Math.max(MIN_HOLD, h?.rest ?? 0) + (h?.windup ?? 0);
}
/** The seconds a step's own move after landing (its hold or its path) needs at capped speed, the anticipation aside. */
function holdNeeds(st: StoryStep): number {
  if (!ownMove(st)) return 0;
  // A step may scale the caps for its own move
  const k = Math.max(1, st.capsScale ?? 1);
  return holdNeedsAtCaps(st) / k;
}
function holdNeedsAtCaps(st: StoryStep): number {
  if (st.path?.length) return secondsAtCaps((u) => alongPath([st.cam, ...st.path!], GLIDE(u)));
  if (st.along) return secondsAtCaps((u) => alongView(st, GLIDE(u)));
  const h = st.hold!, [lng, lat, zoom, bearing, pitch] = st.cam;
  return secondsAtCaps((u) => { const k = GLIDE(u); return [lng, lat, zoom + (h.zoom ?? 0) * k, bearing + (h.bearing ?? 0) * k, pitch + (h.pitch ?? 0) * k]; });
}

/** How far over CAMERA_CAPS step i's own camera goes after its flight (1 = at the caps), sampled every 1/120 s: the
 *  hold, its anticipation and the wind-up together. */
export function holdOver(s: Story, i: number): number {
  const st = s.steps[i];
  if ((!st.hold && !st.along) || st.follow) return 0;
  const land = landsAt(s, i), n = Math.max(2, Math.ceil((st.duration - land) * 120));
  let over = 0, prev = stepCam(s, i, land, 0);
  for (let j = 1; j <= n; j++) {
    const u = land + ((st.duration - land) * j) / n, c = stepCam(s, i, u, 0), d = cameraDelta(prev, c), dt = (st.duration - land) / n;
    over = Math.max(over, d.zoom / dt / CAMERA_CAPS.zoom, d.bearing / dt / CAMERA_CAPS.bearing, d.pitch / dt / CAMERA_CAPS.pitch, d.pan / dt / CAMERA_CAPS.pan) / Math.max(1, st.capsScale ?? 1);
    prev = c;
  }
  return over;
}

/** A hold's amounts played in part (a share k of each). */
const scaleHold = (h: NonNullable<StoryStep['hold']>, k: number): NonNullable<StoryStep['hold']> => ({ ...h, zoom: h.zoom !== undefined ? h.zoom * k : undefined, bearing: h.bearing !== undefined ? h.bearing * k : undefined, pitch: h.pitch !== undefined ? h.pitch * k : undefined });
const sameCam = (a: readonly number[] | undefined, b: readonly number[] | undefined) => (!a && !b) || (!!a && !!b && a.every((v, k) => Math.abs(v - b[k]) < 1e-9));
/** Steps left out of the clip (`clip: false`) are passed over: each flight is paced from the clip's previous step.
 *  Idempotent: a paced story comes back as it is. */
export function paceStory<S extends Story>(s: S, fit = false): S {
  let changed = false;
  const steps = [...s.steps];
  const ov = overviewOf(s);
  let prev = -1;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (st.clip === false) continue;
    let next = st;
    if (prev >= 0 && !st.follow && !steps[prev].follow) {
      const cur = { ...s, steps };
      const from = endView(cur, prev), to = startView(cur, i);
      // A flight that would not change the frame visibly merges into the hold: the step starts where the one
      // before ended, no flight (a plain step only: no path, line, follow or 2D view).
      // A step carrying the move before it on keeps no flight (pacing gave it
      // 0.1 s, and so a key: a still and an ease at every level of the descent).
      if (st.fly === 0 && continues({ ...s, steps }, i)) {
        /* carried on: no flight */
      } else if (st.cut) {
        next = { ...next, fly: 0, arc: undefined, apex: undefined };
      } else if (!visibleMove(from, to) && !sameCam(from, to) && !st.path?.length && !st.along && !st.view && st.fly !== 0) {
        next = { ...next, cam: [...from] as Cam, fly: 0, arc: undefined, apex: undefined };
      } else {
        const apex = chooseApex(ov, from, to, st);
        const before = zoomBefore(steps, prev, landsAt(cur, prev));
        const fly0 = Math.max(flyOf(st), visibleMove(from, to) ? MIN_MOVE : 0, Math.ceil(flightSeconds(planFlight(from, to, st, apex, false, before)) * 10) / 10);
        const fly = st.flyMax !== undefined ? Math.max(MIN_MOVE, Math.min(fly0, st.flyMax)) : fly0;
        if (!!apex !== !!st.arc || !sameCam(apex ?? undefined, st.apex) || fly !== flyOf(st)) next = { ...next, arc: apex ? true : undefined, apex: apex ?? undefined, fly };
      }
    }
    const fly = prev >= 0 ? (next.fly ?? flyOf(next)) : 0;
    // A cut written by hand (`fit`) keeps its lengths: a move with no room for its still holds at capped speed is
    // played in part, or, with under half its room, not at all (a still frame, never a twitch).
    if (fit && next.hold && !next.path?.length && !next.along && ownMove(next) && fly + restLeast(next) > next.duration) {
      const room = next.duration - fly - restLeast(next, false), k = room > 0 ? (0.98 * room) / holdNeeds(next) : 0;
      next = { ...next, hold: scaleHold(next.hold, k >= 0.5 ? Math.min(1, k) : 0) };
    }
    // A step's own move lasts MIN_MOVE at least: a written cut with no room for it holds still instead; the
    // full clip gives it the time.
    if (next.hold && !next.path?.length && !next.along && ownMove(next)) {
      const w = spanOf(next, fly, false, false);
      if (w.to - w.from < MIN_MOVE - 1e-6) {
        if (fit && fly + restLeast(next, false) + MIN_MOVE > next.duration) next = { ...next, hold: scaleHold(next.hold, 0) };
        else next = { ...next, duration: Math.ceil((next.duration + MIN_MOVE - (w.to - w.from)) * 10) / 10, ...(prev >= 0 ? { fly } : {}) };
      }
    }
    const least = Math.ceil((fly + restLeast(next)) * 10) / 10;
    if (least > next.duration) next = { ...next, duration: least, ...(prev >= 0 ? { fly } : {}) };
    // The hold measured as it plays (the anticipation and the wind-up add to the move): its time stretched if over.
    const over = holdOver({ ...s, steps: steps.map((x, k) => (k === i ? next : x)) }, i);
    if (over > 1) next = { ...next, ...(prev >= 0 ? { fly } : {}), duration: Math.ceil((fly + (next.duration - fly) * over * 1.02) * 10) / 10 };
    if (next !== st) { steps[i] = next; changed = true; }
    prev = i;
  }
  return changed ? { ...s, steps } : s;
}
