// The clip follows the walking map's own structure. The start card with the QR code, the location screen, then the
// map: the top bar ("n of N stops visited"), the stop card ("Stop n - you are here", the name, one line), the bottom
// sheet ("Next stop", its metres and minutes, "All stops" / "Show next stop"), and the walk itself: the blue dot
// advancing along the walking route from stop to stop, never a jump. The last stop (the Orthodox Cathedral) adds
// "Enter" and its inside; the walk ends on "You have completed the walk". Pure, on the clip's clock; ui/draw-walk.ts
// paints it, map/quiz-look.ts moves the dot. The legs are the walking routes on OSM ways, their metres measured along
// them, minutes at 75 m a minute.
import type { Story } from './stories';
import type { Lang } from './types';
import type { QuizFrame } from './quiz-clip';
import { joinLegs } from './walk-geo';

type L10n = Record<Lang, string>;
/** A stop's question. */
export interface StopQuiz { options: Record<Lang, string[]>; answer: number }
export interface WalkTour { title: L10n; stops: { name: L10n; text: L10n; at: [number, number]; quiz?: StopQuiz; /** its building's maquette (the hatch while it is a mystery) */ maquette?: string; /** the ring's radius, metres: the building's base inside it */ ringM?: number }[]; legs: { line: [number, number][]; m: number; min: number }[]; qr: string }
export type WalkScreen = 'start' | 'permission' | 'stop' | 'leg' | 'done';
interface WalkFx { walkTour?: { screen: WalkScreen; stop?: number; leg?: number; enter?: boolean; tour?: WalkTour } }

export interface WalkFrame {
  screen: WalkScreen;
  title: string;
  of: number;
  /** Stops visited so far (a stop counts once the dot reaches it). */
  visited: number;
  /** The stop the card is about (0-based), null when none. */
  stop: number | null;
  stopName?: string;
  stopText?: string;
  /** The next stop's number (0-based), its name, metres and minutes along the walking route. */
  next?: { i: number; name: string; m: number; min: number } | null;
  /** The leg walked now: 0..1 along its line. */
  leg?: { i: number; k: number; line: [number, number][] } | null;
  /** The tour's length and minutes (the location screen). */
  totalM: number;
  totalMin: number;
  /** The quiz popup at the stop, before its card: the options, the right one, lit from 0 to 1 at the reveal. */
  quiz?: { options: string[]; answer: number; revealed: number } | null;
  /** The last stop's "Enter" (the inside follows). */
  enter: boolean;
  /** On a walk the card's upper part is the stop just left ("previous stop"), its quiz still shown. */
  previous?: boolean;
  /** The stop's quiz answered (the place known); before, the card keeps the next stop as it was. */
  answered?: boolean;
  /** 0..1, the quiz fading out on the walk after its stop. */
  quizFade?: number;
  /** At the last stop the sheet's lower part is the stop before it (where "next stop" was). */
  prevStop?: { i: number; name: string } | null;
  /** Seconds into the closing card (the graffiti "thank you" sprays on). */
  doneU?: number;
  /** The walk's last stop (the sheet says so, never "completed" yet). */
  last?: boolean;
  /** 0..1 the pointer coming to
   *  the building and clicking it (the click at PICK_CLICK); the quiz opens beside the click after it. */
  pick?: number | null;
  /** 0..1 the pointer going to the popup's "Go to next stop" and clicking it, near the stop's end. */
  nextPick?: number | null;
  /** That button in the frame (shares), set by the frame's drawer from the map. */
  nextAt?: [number, number] | null;
  /** The stop's point on its building (the "?" marker the pointer clicks). */
  stopAt?: [number, number];
  /** That point in the frame (shares of width and height), set by the frame's drawer from the map. */
  pickAt?: [number, number] | null;
  /** 0..1 over the last stop's card: the pointer comes to "Enter" and clicks it. */
  clickAt?: number | null;
  /** 0..1 the step's entrance (the cards come in). */
  enter01: number;
  qr: string;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** The share of a stop's step the quiz popup takes, and where its answer lights. */
export const QUIZ_ASK = 0.55, QUIZ_REVEAL = 0.3;
/** After the answer the quiz stays open with the place's text on the sheet below, both closing here. */
/** At a stop the pointer starts for the building once the camera has turned to it (PICK_FROM s in, the
 *  first stop sooner), takes PICK_S to reach it and click; the quiz opens at the click, its answer lights QUIZ_THINK s
 *  later; at the last stop "Enter" is clicked ENTER_AFTER s after the answer. */
export const PICK_FROM = 1.6, PICK_FROM_FIRST = 0.6, PICK_S = 1.1, PICK_CLICK = 0.72, QUIZ_THINK = 1.3, ENTER_AFTER = 0.6;
/** The last NEXT_S s of a stop the pointer goes to "Go to next stop" on the popup and clicks it. */
export const NEXT_S = 1.5;
/** The popup and the hatch are the click controller's (map/ask-controller.ts, real clicks in the
 *  clip too, map/clip-clicks.ts), no longer set from the clock here; kept for a story without that controller. */
const CLOCK_POPUP = false as boolean;
export const QUIZ_CLOSE = 1.01; // Every panel stays on the map; the quiz stays until the next stop
/** Seconds a pulse of the ring at the building takes. */
export const RING_PERIOD = 1.6;
/** The tour's data: on the first step that carries it. */
export const tourOf = (s: Pick<Story, 'steps'>): WalkTour | null => {
  for (const st of s.steps) { const t = (st.fx as WalkFx | undefined)?.walkTour?.tour; if (t) return t; }
  return null;
};

export function walkAt(s: Pick<Story, 'steps'>, t: number, lang: Lang, reduced = false): WalkFrame | null {
  const tour = tourOf(s);
  if (!tour) return null;
  let start = 0;
  for (const st of s.steps) {
    const last = st === s.steps[s.steps.length - 1];
    if (t < start + st.duration || last) {
      const w = (st.fx as WalkFx | undefined)?.walkTour;
      if (!w) return null;
      const u = Math.max(0, t - start), d = Math.max(0.001, st.duration), n = tour.stops.length;
      const base = { title: tour.title[lang], of: n, totalM: tour.legs.reduce((a, l) => a + l.m, 0), totalMin: tour.legs.reduce((a, l) => a + l.min, 0), enter01: reduced || start === 0 ? 1 : clamp01(u / 0.35), qr: tour.qr, enter: false, answered: true }; // Every panel on the very first frame
      if (w.screen === 'start' || w.screen === 'permission') return { ...base, screen: w.screen, visited: 0, stop: null };
      if (w.screen === 'done') return { ...base, screen: 'done', visited: n, stop: null, next: null, doneU: reduced ? 99 : u };
      if (w.screen === 'leg' && w.leg !== undefined) {
        const L = tour.legs[w.leg], k = reduced ? 1 : clamp01(u / d);
        const nx = w.leg + 1;
        const pq = tour.stops[w.leg].quiz;
        return { ...base, screen: 'leg', visited: w.leg + 1, stop: w.leg, previous: true, stopName: tour.stops[w.leg].name[lang], stopText: tour.stops[w.leg].text[lang],
          // The stop's quiz stays a while into the walk, then fades (over the walk's first 35 %)
          ...(pq && k < 0.35 ? { quiz: { options: pq.options[lang], answer: pq.answer, revealed: 1 }, quizFade: reduced ? 1 : clamp01((0.35 - k) / 0.12) } : {}), enter01: 1, leg: { i: w.leg, k, line: L.line },
          next: { i: nx, name: tour.stops[nx].name[lang], m: Math.round(L.m * (1 - k)), min: Math.max(1, Math.round((L.m * (1 - k)) / 75)) } };
      }
      const i = w.stop ?? 0, L = tour.legs[i], q = tour.stops[i].quiz;
      // The quiz asks; at the answer it stays open and the sheet below gets the place (its name and
      // line); then both close together and the sheet moves on to the next stop (or, at the last, "Enter")
      const p0 = i === 0 ? PICK_FROM_FIRST : PICK_FROM, clickT = p0 + PICK_CLICK * PICK_S;
      const at = q ? (reduced ? 0 : clickT + QUIZ_THINK) : 0, close = q ? QUIZ_CLOSE * d : 0;
      const clicked = reduced || u >= clickT;
      const open = !!q && clicked && u < close, answered = !q || u >= at;
      const revealed = !q || u < at ? 0 : reduced ? 1 : clamp01((u - at) / 0.25);
      const enterT = at + ENTER_AFTER;
      return { ...base, screen: 'stop', visited: i + 1, stop: i, enter: !!w.enter && answered,
        stopAt: ((st.fx as { askMarker?: { at: [number, number] } } | undefined)?.askMarker?.at ?? tour.stops[i].at) as [number, number],
        pick: reduced || !q ? null : u < p0 ? 0 : clamp01((u - p0) / PICK_S),
        ...(open ? { quiz: { options: q!.options[lang], answer: q!.answer, revealed } } : {}),
        // Once answered, the place stays on the card above the next stop until the walk starts
        ...(answered ? { stopName: tour.stops[i].name[lang], stopText: tour.stops[i].text[lang] } : {}),
        enter01: open ? (reduced ? 1 : clamp01((u - clickT) / 0.3)) : base.enter01, answered,
        // before the answer the card keeps the stop just reached as "next" (0 m, not updated); the first stop shows its next
        next: !L ? null : !answered && i > 0 ? { i, name: tour.stops[i].name[lang], m: 0, min: 0 } : L ? { i: i + 1, name: tour.stops[i + 1].name[lang], m: L.m, min: L.min } : null,
        nextPick: L && answered && !reduced && u > d - NEXT_S ? clamp01((u - (d - NEXT_S)) / NEXT_S) : null,
        prevStop: !L && i > 0 ? { i: i - 1, name: tour.stops[i - 1].name[lang] } : null, last: !L, clickAt: w.enter && answered ? clamp01((u - enterT) / Math.max(0.001, d - enterT)) : null };
    }
    start += st.duration;
  }
  return null;
}

/** Where the walker stands at stop `i`: the walking route's own end there (on the street, not the building's centre),
 *  so the dot and the camera never jump between a stop and its walks. */
export function stopPoint(tour: WalkTour, i: number): [number, number] {
  const out = tour.legs[i]?.line[0], inn = tour.legs[i - 1]?.line.at(-1);
  return (out ?? inn ?? tour.stops[i].at) as [number, number];
}

/** The map's share of a walk frame (map/quiz-look.ts): the dot on the leg walked now, or standing at the stop. */
export function walkMapFrame(s: Pick<Story, 'steps'>, t: number, lang: Lang, reduced = false): QuizFrame | null {
  const f = walkAt(s, t, lang, reduced), tour = tourOf(s);
  if (!f || !tour || f.screen === 'start' || f.screen === 'permission') return null;
  // the walking map's state: the whole route and the metres walked along it (its state.walked)
  const route = routeOf(tour), before = (i: number) => tour.legs.slice(0, i).reduce((a, l) => a + l.m, 0);
  const walkedM = f.leg ? before(f.leg.i) + f.leg.k * tour.legs[f.leg.i].m : f.stop !== null ? before(f.stop) : before(tour.legs.length);
  // the ring at the building in play: the stop reached, or the one the dot walks to; one pulse every RING_PERIOD s
  const ringI = f.leg ? f.leg.i + 1 : f.stop;
  const ring = ringI !== null && ringI !== undefined ? { at: tour.stops[ringI].at, m: tour.stops[ringI].ringM ?? 40, phase: reduced ? 0 : (t % RING_PERIOD) / RING_PERIOD } : null;
  // The building ahead a mystery, hatched: on the walk to it, and at it until the answer lights (then
  // its own look comes back as the answer does)
  const hi = f.leg ? f.leg.i + 1 : f.screen === 'stop' ? f.stop : null, hid = hi !== null && hi !== undefined ? tour.stops[hi]?.maquette : undefined;
  const hatch = hid ? { id: hid, k: f.leg ? 1 : f.screen === 'stop' ? 1 - (f.quiz?.revealed ?? (f.answered ? 1 : 0)) : 0 } : null;
  // The quiz as a popup on the map beside the "?" (map/ask-pop.ts), so the export records it with the map
  const K = lang === 'ro' ? { arrived: (n: number) => `OPRIREA ${n} - AI AJUNS`, prev: (n: number) => `OPRIREA ${n} - OPRIREA PRECEDENTĂ`, which: 'Ce loc este acesta?', next: 'Mergi la următoarea oprire' }
    : { arrived: (n: number) => `STOP ${n} - YOU HAVE ARRIVED`, prev: (n: number) => `STOP ${n} - PREVIOUS STOP`, which: 'Which place is this?', next: 'Go to next stop' };
  const ask = f.quiz && f.stop !== null ? { at: f.stopAt ?? tour.stops[f.stop].at, kicker: f.previous ? K.prev(f.stop + 1) : K.arrived(f.stop + 1), title: K.which, options: f.quiz.options, answer: f.quiz.answer,
    revealed: f.quiz.revealed, ...(f.answered && f.stopName ? { name: f.stopName, text: f.stopText } : {}), side: 'right' as const, ...(f.screen === 'stop' && f.answered && !f.last ? { next: K.next, press: (f.nextPick ?? 0) > 0.72 && (f.nextPick ?? 0) < 0.86 } : {}),
    opacity: f.enter01 * (f.quizFade ?? 1), scale: 0.7 + 0.3 * (1 - (1 - Math.min(1, f.enter01 / 0.7)) ** 3) } : null;
  return { kind: 'round', round: 0, of: f.of, found: f.visited, revealed: 1, enter: 1, grow: 0, progress: 0, route, walkedM, ring, walking: !!f.leg && f.leg.k < 1, ...(CLOCK_POPUP ? { ask, hatch } : {}) };
}

const routes = new WeakMap<WalkTour, [number, number][]>();
/** The tour's one route, the legs joined (cached). */
export function routeOf(tour: WalkTour): [number, number][] {
  let r = routes.get(tour);
  if (!r) { r = joinLegs(tour.legs.map((l) => l.line)); routes.set(tour, r); }
  return r;
}
