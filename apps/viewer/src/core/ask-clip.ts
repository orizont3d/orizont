// The question typed in the question field and what each of its three fragments does on the map, on the clip's clock
// (Play and the export draw the same frame). The fragments: the place (the camera flies there), what to count (the
// schools come in, the same frame) and the distance (the 750 m circle grows from the centre); one accent for the
// fragment lit and for what it makes appear. Then the count (the schools inside light up in groups, one counter), and
// the return: the circle becomes the zone walked in 10 minutes on the street network
// (pipeline/sources/school_reach.py), the count changes. Every number comes from the manifest (`school-walk`), none
// from here. Pure: map/ask-look.ts draws the map side, ui/data-story/ask-field.ts the field, the counter and the
// bars.
//
// A step asks with `fx.askMap` (each element the step shows is named on it; `true` = there from the step's start, a
// window [from, to] in seconds = coming in over it):
//   { enabled, base?, question?: {en, ro}, type?: [a, b], hl?: { role, at? }, pulse?, origin?, schools?, circle?,
//     count?, walk?, counter?, bars? }
// `base` is the step's length the times are written for: a cut that shortens the step scales them with it.
import type { Lang } from './types';
import type { Story } from './stories';
import { fold } from './ask';
import type { Manifest } from '@orizont3d/data/manifest';
import { askRecordedOr, type AskAnswer } from './ask-api';

export type Role = 'place' | 'what' | 'distance';
export type Win = boolean | [number, number];
export interface AskLook {
  enabled: boolean; base?: number;
  /** The question as typed (the story's own, read by the same rules as the app's question field). */
  question?: Record<Lang, string>;
  type?: [number, number]; hl?: { role: Role; at?: number }; pulse?: number;
  origin?: Win; schools?: Win; circle?: Win; count?: Win; walk?: Win; counter?: Win; bars?: Win;
  /** The method switch "Straight line | On foot" (the search's own mode control), shown
   *  on the step and pressed at this time (s); the walk zone is drawn after it, the circle kept as a ghost. */
  toggle?: number;
  /** False hides the field on the step. */
  field?: boolean;
}

/** One accent for the fragment lit and for what it makes appear (white text on it 5.9:1; 3.5:1 or more on the
 *  civic theme's map, its marks on a dark casing). */
export const ASK_ACCENT = '#b23c0a';
export const ASK_CASING = '#2a1408';
/** The walk's rings, a sequential ramp of falling lightness around the accent: near (half the
 *  minutes) light amber, far (one and a half) dark plum; the order reads without hue. */
export const ASK_RING_NEAR = '#e9a23b';
export const ASK_RING_FAR = '#5a2147';
/** The schools the answer leaves out, faded (still visible, not counted). */
export const ASK_OUT = '#55707b';
/** The schools light in this many groups. */
export const GROUPS = 3;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const win = (w: Win | undefined, u: number, k: number, reduced: boolean): number => {
  if (!w) return 0;
  if (w === true) return 1;
  const [a, b] = [w[0] * k, w[1] * k];
  if (reduced) return u >= a ? 1 : 0;
  return smooth((u - a) / Math.max(0.01, b - a));
};

export interface Fragment { text: string; start: number; end: number; role: Role }

// The clip's answer is the query service's, recorded (data/<place>/ask-fixtures/, core/ask-api.ts): its fragments
// light the question, its flags light the schools, its zone is drawn. Loaded once per clip and language
// (prepareAskClip); without it the field is typed but nothing is lit or counted (null over wrong).
const answers = new Map<Lang, AskAnswer>();
export const askAnswer = (lang: Lang) => answers.get(lang) ?? null;
export function setAskAnswer(lang: Lang, a: AskAnswer | null) { if (a) answers.set(lang, a); else answers.delete(lang); }

/** The question a story's clip types, in a language (the first step that has one). */
export function questionOf(s: Pick<Story, 'steps'>, lang: Lang): string | null {
  for (const st of s.steps) { const q = (st.fx as { askMap?: AskLook } | undefined)?.askMap?.question?.[lang]; if (q) return q; }
  return null;
}

/** Load the recorded answer of the story's question and check it against the manifest: the data version (in its key
 *  and its file), and its counts against the pipeline's (`school-walk` n_circle / n_walk). `{ ok: true }` for a story
 *  without the question; an error the export stops on otherwise. */
export async function prepareAskClip(s: Pick<Story, 'steps' | 'place'>, manifest: Manifest | null, lang: Lang, load: (path: string) => Promise<unknown>): Promise<{ ok: true } | { ok: false; error: string }> {
  const q = questionOf(s, lang);
  if (!q) return { ok: true };
  const r = await askRecordedOr(s.place, q, manifest, load);
  if (!r.ok) { setAskAnswer(lang, null); return { ok: false, error: `no recorded answer for "${q}" (${r.error})` }; }
  const st = (manifest as unknown as Record<string, { stats?: Record<string, unknown> }> | null)?.['school-walk']?.stats;
  if (!st || r.value.countCircle !== st.n_circle || r.value.countWalk !== st.n_walk) {
    setAskAnswer(lang, null);
    return { ok: false, error: `the recorded answer (${r.value.countCircle} / ${r.value.countWalk}) is not the manifest's (${String(st?.n_circle)} / ${String(st?.n_walk)})` };
  }
  setAskAnswer(lang, r.value);
  return { ok: true };
}

/** The three fragments of a question, by the rules of core/ask.ts (the kind words, the distance, the place after the
 *  last connector), as character ranges of the text as typed. A fragment not found is left out (never guessed). */
export function fragmentsOf(text: string, place: string): Fragment[] {
  // A fold that keeps every character's position (core/ask.ts fold, one character at a time).
  const f = [...text.normalize('NFC')].map((c) => fold(c) || ' ').join('').toLowerCase();
  const src = [...text.normalize('NFC')].join('');
  const out: Fragment[] = [];
  const at = (needle: string, role: Role) => {
    const n = fold(needle);
    const i = f.indexOf(n);
    if (i >= 0 && n) out.push({ text: src.slice(i, i + n.length), start: i, end: i + n.length, role });
  };
  at(place, 'place');
  const kind = ['schools', 'school', 'scoli', 'scoala'].find((w) => new RegExp(`(^| )${w}( |$)`).test(f));
  if (kind) { const i = f.search(new RegExp(`(^| )${kind}( |$)`)); const s = f[i] === ' ' ? i + 1 : i; out.push({ text: src.slice(s, s + kind.length), start: s, end: s + kind.length, role: 'what' }); }
  const d = /(\d+(?:[.,]\d+)?)\s*(minutes|minute|minut|mins|min)\b/.exec(f);
  if (d) out.push({ text: src.slice(d.index, d.index + d[0].length), start: d.index, end: d.index + d[0].length, role: 'distance' });
  return out.sort((a, b) => a.start - b.start);
}

export interface AskFrame {
  field: { text: string; shown: number; caret: boolean; hl: Fragment | null; hlAlpha: number; pulse: number } | null;
  map: { origin: number; schools: number; circle: number; circleAlpha: number; lit: number; walk: number; lang: Lang };
  counter: { alpha: number; lit: number; walk: number } | null;
  bars: { alpha: number; grow: number } | null;
  /** The method switch: its opacity, and pressed "on foot" (1) or not (0). */
  toggle: { alpha: number; on: number } | null;
}

const PLACE_OF: Record<string, string> = { 'cluj-napoca': 'Piața Mihai Viteazu' };

/** The frame `t` seconds into the clip (null on a step without the question). `reduced`: the typing, the circle's
 *  growth, the groups and the morph become cuts and cross-fades. */
export function askAt(s: Pick<Story, 'steps' | 'place'>, t: number, lang: Lang, reduced = false): AskFrame | null {
  let start = 0;
  for (const st of s.steps) {
    const last = st === s.steps[s.steps.length - 1];
    if (t < start + st.duration || last) {
      const look = (st.fx as { askMap?: AskLook } | undefined)?.askMap;
      if (!look?.enabled) return null;
      const u = Math.max(0, t - start), k = look.base ? st.duration / look.base : 1;
      return frameOf(look, u, k, lang, reduced, PLACE_OF[s.place] ?? '', start + u);
    }
    start += st.duration;
  }
  return null;
}

export function frameOf(look: AskLook, u: number, k: number, lang: Lang, reduced: boolean, place: string, clock = u): AskFrame {
  const text = look.question?.[lang] ?? '';
  let field: AskFrame['field'] = null;
  if (look.question && look.field !== false) {
    const n = [...text].length;
    const typing = look.type && !reduced ? Math.min(1, Math.max(0, (u - look.type[0] * k) / Math.max(0.01, (look.type[1] - look.type[0]) * k))) : look.type ? (u >= look.type[0] * k ? 1 : 0) : 1;
    const shown = Math.floor(typing * n);
    const typingNow = !!look.type && typing > 0 && typing < 1;
    // The caret: solid while typing, in the clip's first second (a still first frame) and under reduced motion;
    // else it blinks (0.5 s on, 0.5 s off).
    const caret = typingNow || reduced || clock < 1 ? true : Math.floor(u * 2) % 2 === 0;
    // The service's fragments (its roles: place, what, distance); none lit without its answer.
    void place;
    const served = askAnswer(lang)?.parsed?.fragments ?? [];
    const frag = look.hl ? (served.find((x) => x.role === look.hl!.role) as Fragment | undefined) ?? null : null;
    const hlAlpha = frag ? win([look.hl!.at ?? 0, (look.hl!.at ?? 0) + 0.3], u, k, reduced) : 0;
    const pulse = look.pulse !== undefined && !reduced ? Math.max(0, 1 - Math.abs(u - look.pulse * k) / 0.35) : 0;
    field = { text, shown, caret, hl: frag, hlAlpha, pulse };
  }
  const walk = win(look.walk, u, k, reduced);
  const count = win(look.count, u, k, reduced);
  // The groups: each lights at once when its turn comes (the counter steps with them).
  const lit = look.count === true ? 1 : reduced ? count : Math.floor(count * GROUPS + 1e-9) / GROUPS;
  const counterA = win(look.counter, u, k, reduced);
  const barsA = win(look.bars, u, k, reduced);
  return {
    field,
    map: { origin: win(look.origin, u, k, reduced), schools: win(look.schools, u, k, reduced), circle: reduced ? (look.circle ? 1 : 0) : win(look.circle, u, k, false), circleAlpha: win(look.circle, u, k, reduced), lit, walk, lang },
    counter: counterA > 0 && askAnswer(lang) ? { alpha: counterA, lit, walk } : null,
    bars: barsA > 0 ? { alpha: barsA, grow: reduced ? 1 : barsA } : null,
    toggle: look.toggle !== undefined ? { alpha: win([0, 0.3], u, k, reduced), on: u >= look.toggle * k ? 1 : 0 } : null,
  };
}

/** The counter's value: the circle's count lit so far, then (with the walk) the count on foot. */
// The count on foot only once the walked zone is drawn (the number after the geometry).
export const counterValue = (c: { lit: number; walk: number }, nCircle: number, nWalk: number) => (c.walk >= 1 ? nWalk : Math.round(c.lit * nCircle));

/** A circle of `m` metres around `c` as an n-gon (lng / lat), its radius scaled by `share` (0 = a point). */
export function circleRing(c: [number, number], m: number, share = 1, n = 128): [number, number][] {
  const r = Math.max(0.5, m * share), kx = 111320 * Math.cos((c[1] * Math.PI) / 180), out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; out.push([c[0] + (r * Math.cos(a)) / kx, c[1] + (r * Math.sin(a)) / 111320]); }
  return out;
}

/** The zone's reach along each of `n` directions from the centre (metres, the farthest crossing of its outer ring),
 *  so the circle can move onto it point by point. */
export function radialProfile(ring: [number, number][], c: [number, number], n = 128): number[] {
  const kx = 111320 * Math.cos((c[1] * Math.PI) / 180), ky = 111320;
  const pts = ring.map(([x, y]) => [(x - c[0]) * kx, (y - c[1]) * ky] as const);
  const out: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
    let best = 0;
    for (let j = 0; j < pts.length - 1; j++) {
      const [x1, y1] = pts[j], [x2, y2] = pts[j + 1], ex = x2 - x1, ey = y2 - y1;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = (x1 * ey - y1 * ex) / den, s = (x1 * dy - y1 * dx) / den;
      if (t > 0 && s >= 0 && s <= 1) best = Math.max(best, t);
    }
    out.push(best);
  }
  return out;
}

/** The ring between the circle (k = 0) and the zone's profile (k = 1), point by point along the same directions. */
export function morphRing(c: [number, number], m: number, profile: number[], k: number): [number, number][] {
  const n = profile.length - 1, kx = 111320 * Math.cos((c[1] * Math.PI) / 180), out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI, r = m + (profile[i] - m) * k;
    out.push([c[0] + (r * Math.cos(a)) / kx, c[1] + (r * Math.sin(a)) / 111320]);
  }
  return out;
}

let current: AskFrame | null = null;
let listener: ((r: AskFrame | null) => void) | null = null;
const q = (x: number) => Math.round(x * 64) / 64;
/** The frame for the map (map/ask-look.ts), sent only when what the map draws changes. */
export function setAsk(r: AskFrame | null) {
  const v = r && { ...r, field: null, counter: null, bars: null, toggle: null, map: { ...r.map, origin: q(r.map.origin), schools: q(r.map.schools), circle: q(r.map.circle), circleAlpha: q(r.map.circleAlpha), lit: q(r.map.lit), walk: q(r.map.walk) } };
  if (JSON.stringify(v) === JSON.stringify(current)) return;
  current = v; listener?.(v);
}
export function onAsk(fn: ((r: AskFrame | null) => void) | null) { listener = fn; if (fn) fn(current); }
