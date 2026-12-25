// The riddles played as a quiz with a game look, on the clip's own clock (Play and the export alike). Pure;
// ui/draw-quiz.ts paints it, core/story-fx.ts puts the stops and the legs on the map. Mechanics after four earlier
// demos: the numbered stops, "n of N found" and the "next stop, km" bar of the walking map; the answer's walking
// rings of the development map; the "n of N" steps of the walkthrough; the ranked bars of the scroll story for the
// results. The distances are great-circle metres between the real points, never typed.
import type { Story } from './stories';
import type { Lang } from './types';

type L10n = Record<Lang, string>;
export interface QuizRound {
  /** 1-based round and the number of rounds. */
  round: number;
  of: number;
  /** The options, in the order shown; `answer` is the right one's index. */
  options: Record<Lang, string[]>;
  answer: number;
  /** The share of the step (0..1) at which the right option lights (the cut's own duration counts). */
  reveal?: number;
  /** The next stop's point (the distance is measured, its name is never given before its round). */
  next?: [number, number];
  /** The walk to the next stop along the streets (OSM, walking route): its line, metres and minutes. Without it the
   *  leg is the straight line and says so. */
  walk?: { line: [number, number][]; m: number; min: number };
  /** The answer's point (the distance to `next` starts here). */
  at: [number, number];
  /** The stop card after the reveal (the walking map's card): the answer's name and one line about it. */
  name?: Record<Lang, string>;
  text?: Record<Lang, string>;
  /** The nearest real amenities (OpenStreetMap, straight-line metres; the development map's "within walking distance"). */
  nearby?: { kind: string; label: Record<Lang, string>; name: string | null; m: number | null; min: number | null }[];
  /** The walkthrough's step inside for this stop (its panel, its window). */
  inside?: import('./step-inside').InsideFx;
}
export interface QuizResults { title: L10n; stops: { name: L10n; at: [number, number] }[]; /** the legs walked, metres (else straight lines) */ legsM?: number[] }

/** The quiz popup on the map, beside the "?" on the stop's building (map/ask-pop.ts). */
export interface AskPop {
  at: [number, number];
  kicker: string;
  title: string;
  options: string[];
  answer: number;
  /** 0..1 the right answer lit. */
  revealed: number;
  /** A wrong option picked (the app), marked coral. */
  wrong?: number | null;
  /** The place, once answered: its name and line under the options. */
  name?: string;
  text?: string;
  /** 0..1 the popup's own opacity (its entrance, its fade on the walk after). */
  opacity: number;
  /** "Go to next stop" under the answer (its label; none at the last stop), pressed while clicked. */
  next?: string;
  press?: boolean;
  /** 0.7..1 its pop-in (the original globe's popup: scale 0.7 to 1 over 0.25 s); 1 when absent. */
  scale?: number;
  /** Which side of the "?" it stands (its tip on the other): 'right' by default, 'left' near the frame's right edge. */
  side?: 'left' | 'right';
}

export interface QuizFrame {
  kind: 'round' | 'hook' | 'results';
  round: number;
  of: number;
  found: number;
  options?: string[];
  answer?: number;
  /** 0 before the reveal, up to 1 just after it. */
  revealed: number;
  /** 0..1, the options' entrance. */
  enter: number;
  nextKm?: number | null;
  results?: { name: string; km: number }[];
  resultsTitle?: string;
  totalKm?: number;
  /** 0..1 the bars' growth. */
  grow: number;
  /** The walk to the next stop, about (the walking map's 4.5 km/h). */
  walkMin?: number | null;
  /** The distance is along the streets (true) or in a straight line. */
  routed?: boolean;
  /** The stop card (after the reveal). */
  stop?: { name: string; text: string; scene?: import('./step-inside').InsideScene; kicker?: string } | null;
  /** The leg to the next stop drawn so far (0..1, after the reveal), from `legFrom` to `legTo`. */
  leg?: { from: [number, number]; to: [number, number]; k: number; line?: [number, number][] } | null;
  /** The walking map's whole route and the metres walked along it (the walked line and the dot follow them). */
  route?: [number, number][];
  walkedM?: number;
  /** The stop's quiz popup drawn into the map (map/ask-pop.ts); null hides it, absent leaves it. */
  ask?: AskPop | null;
  /** The mystery building hatched (its maquette id, 0..1); null none, absent leaves it. */
  hatch?: { id: string; k: number } | null;
  /** The walker on the way (striding), not standing at a stop. */
  walking?: boolean;
  /** The pulsing ring on the ground at the base of the building in play; phase 0..1. */
  ring?: { at: [number, number]; m?: number; phase: number } | null;
  /** The tour's progress over the quiz (0..1; the scroll story's slider). */
  progress: number;
  /** The five stops as the development map's list: the name once found, the riddle's number before. */
  list?: { label: string; state: 'done' | 'active' | 'todo' }[];
  /** The stop card's nearby amenities, in the frame's language. */
  nearby?: { kind?: string; label: string; name: string | null; min: number | null; m: number | null }[];
  /** On the results: the stop lit on the map and in the bars together (the scroll story's linked ranking). */
  hi?: number | null;
  /** On the results: the stop points (for the map's highlight). */
  stops?: [number, number][];
}

/** The walking map's minutes: 4.5 km/h, whole minutes, at least 1 (its geo.js walkMinutes). */
export const walkMinutes = (m: number) => Math.max(1, Math.round(m / 75));
/** Seconds the leg takes to draw itself after the reveal. */
export const LEG_DRAW = 1.8;

const R = 6_371_008.8;
/** Great-circle metres between two lng / lat points. */
export function metres(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const REVEAL = 0.55;
const RIDDLE: Record<Lang, (n: number) => string> = { en: (n) => `Riddle ${n}`, ro: (n) => `Ghicitoarea ${n}` };

interface QuizFx { quiz?: QuizRound; quizHook?: { of: number }; quizResults?: QuizResults; quizMap?: { stops: [number, number][]; names?: Record<Lang, string>[] } }

export function quizAt(s: Pick<Story, 'steps'>, t: number, lang: Lang, reduced = false): QuizFrame | null {
  let start = 0;
  for (const st of s.steps) {
    const last = st === s.steps[s.steps.length - 1];
    if (t < start + st.duration || last) {
      const fx = (st.fx ?? {}) as QuizFx, u = Math.max(0, t - start), d = Math.max(0.001, st.duration);
      if (fx.quizHook) return { kind: 'hook', round: 0, of: fx.quizHook.of, found: 0, revealed: 0, enter: reduced ? 1 : clamp01(u / 0.4), grow: 0, progress: 0 };
      const q = fx.quiz;
      if (q) {
        const at = (q.reveal ?? REVEAL) * d;
        const revealed = u < at ? 0 : reduced ? 1 : clamp01((u - at) / 0.25);
        const m = q.walk ? q.walk.m : q.next ? metres(q.at, q.next) : null;
        const found = q.round - 1 + (u >= at ? 1 : 0);
        const names = fx.quizMap?.names;
        const list = names?.map((n, i) => ({ label: i < found ? n[lang] : RIDDLE[lang](i + 1), state: (i < found ? 'done' : i === q.round - 1 ? 'active' : 'todo') as 'done' | 'active' | 'todo' }));
        const nearby = u >= at ? q.nearby?.map((r) => ({ kind: r.kind, label: r.label[lang], name: r.name, min: r.min, m: r.m })) : undefined;
        return { kind: 'round', round: q.round, of: q.of, found: q.round - 1 + (u >= at ? 1 : 0), options: q.options[lang], answer: q.answer, revealed, enter: reduced ? 1 : clamp01(u / 0.35), nextKm: m === null ? null : m / 1000, walkMin: m === null ? null : walkMinutes(m), grow: 0,
          stop: u >= at && q.name ? { name: q.name[lang], text: q.text?.[lang] ?? '', scene: q.inside?.scene, kicker: q.inside?.kicker[lang] } : null,
          leg: q.next && u >= at ? { from: q.at, to: q.next, k: reduced ? 1 : clamp01((u - at) / LEG_DRAW), line: q.walk?.line } : null, routed: !!q.walk,
          progress: clamp01((q.round - 1 + clamp01(u / d)) / q.of), list, nearby };
      }
      const r = fx.quizResults;
      if (r) {
        const legs = r.stops.map((p, i) => (i === 0 ? 0 : (r.legsM?.[i - 1] ?? metres(r.stops[i - 1].at, p.at)) / 1000));
        const grow = reduced ? 1 : clamp01((u - 0.3) / 1.6);
        // after the bars, each stop lit in turn on the map and in its bar (the linked ranking), over the rest of the step
        const lit = reduced ? null : u < 2 ? null : Math.min(r.stops.length - 1, Math.floor(((u - 2) / Math.max(0.5, d - 2.4)) * r.stops.length));
        return { kind: 'results', round: r.stops.length, of: r.stops.length, found: r.stops.length, revealed: 1, enter: 1, results: r.stops.map((p, i) => ({ name: p.name[lang], km: legs[i] })), resultsTitle: r.title[lang], totalKm: legs.reduce((a, b) => a + b, 0), grow, progress: 1, routed: !!r.legsM, hi: lit, stops: r.stops.map((p) => p.at) };
      }
      return null;
    }
    start += st.duration;
  }
  return null;
}

/** km as shown, with the language's decimal mark. */
export const kmText = (km: number, lang: Lang) => `${km.toFixed(1).replace('.', lang === 'ro' ? ',' : '.')} km`;

// The leg drawing itself on the map (map/quiz-look.ts listens), sent on every frame like the other clip tracks.
let current: QuizFrame | null = null;
let listener: ((q: QuizFrame | null) => void) | null = null;
export function setQuizMap(q: QuizFrame | null) {
  if (q === null && current === null) return;
  current = q; listener?.(q);
}
export function onQuizMap(fn: ((q: QuizFrame | null) => void) | null) { listener = fn; if (fn) fn(current); }
/** The leg's line `k` of the way from `a` to `b` (straight, as the walking map's own legs between two stops). */
export function legLine(a: [number, number], b: [number, number], k: number, line?: [number, number][]): [number, number][] {
  const t = clamp01(k);
  if (!line || line.length < 2) return [a, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]];
  // along the walking route: the part `k` of its length (the walking map's "walked" slice)
  const seg = line.slice(1).map((p, i) => metres(line[i], p)), total = seg.reduce((x, y) => x + y, 0), want = total * t;
  const out: [number, number][] = [line[0]];
  let run = 0;
  for (let i = 0; i < seg.length; i++) {
    if (run + seg[i] >= want) { const f = seg[i] > 0 ? (want - run) / seg[i] : 0; out.push([line[i][0] + (line[i + 1][0] - line[i][0]) * f, line[i][1] + (line[i + 1][1] - line[i][1]) * f]); return out; }
    run += seg[i]; out.push(line[i + 1]);
  }
  return out;
}
