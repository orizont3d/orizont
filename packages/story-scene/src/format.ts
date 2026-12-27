// SPDX-License-Identifier: Apache-2.0
// A story of the app as the Map Stories page reads it: per step the camera inside MapLibre's limits, the length, the
// flight, the title, the text without its title in front, the clip's lines as overlay zones, the step's effects and
// every other part the story format has no field for as `x-<key>`, the modules it shows; at the story level the place,
// the theme, the clip's music, the modules and the story's own parts the page reads. The numbers in the texts are
// filled from the place's manifest; the texts stay in both languages. Pure: no DOM, no fetch.
//
// The story given is the one its file holds once the public build has read it (the public cut, the working notes
// cleaned), before the app paces it for its own Play. The per-step `layers` of the built file are not written: the page
// drops them on reading (story.html) and shows each step's `x-modules`.
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Story } from '@orizont3d/viewer/core/stories';
import type { Lang, Place } from '@orizont3d/viewer/core/types';

/** What the conversion needs besides the story. */
export interface PageContext {
  /** The place's manifest (data/<place>/manifest.json); null fills every figure with "-", as fillNumbers does. */
  manifest: Manifest | null;
  /** The place the page stands on, in its public form: its id is the story's `x-place`, its credits the steps' source lines. */
  place: Pick<Place, 'id'> & { credits?: Record<string, unknown> };
  /** The page's own changes over the story, by step index (the examples' tools/page-overrides.json `steps[<story id>]`),
   *  merged over the step as the build does. */
  overrides?: Record<string, Record<string, unknown>>;
}

type Txt = Partial<Record<Lang, string>> | string | undefined;
type Obj = Record<string, unknown>;
/** A step of the page (the built file's step, without `layers`). */
export interface PageStep { camera: { center: [number, number]; zoom: number; bearing: number; pitch: number }; duration: number; flight?: number; title: Txt; text: Txt; [k: `x-${string}`]: unknown }
/** A story of the page (the built file). */
export interface PageStory { $schema: string; version: 1; id: string; title: Txt; steps: PageStep[]; [k: `x-${string}`]: unknown }

/** The step keys the page reads in its own fields (or not at all); every other key is written as `x-<key>`. */
const KNOWN = new Set(['cam', 'duration', 'text', 'title', 'modules', 'fly', 'credits', 'sub', 'short', 'hold', 'theme', 'clip']);
/** The story keys the page reads, written as `x-<key>` when the story has them. */
const STORY_KEYS = ['cover', 'card', 'effects', 'projection', 't', 'cartouche', 'flyOutLabels', 'flags'];
const LEGEND_NONE = 'This step shows no legend.';

/** MapLibre's limits: zoom 0 to 24, pitch 0 to 85. */
const camera = (c: number[]): PageStep['camera'] =>
  ({ center: [c[0]!, c[1]!], zoom: Math.min(24, Math.max(0, c[2]!)), bearing: c[3] ?? 0, pitch: Math.min(85, Math.max(0, c[4] ?? 0)) });

const fill = (t: Txt, m: Manifest | null): Txt => {
  if (!t) return t;
  if (typeof t === 'string') return fillNumbers(t, m, 'en');
  return Object.fromEntries(Object.entries(t).map(([l, v]) => [l, typeof v === 'string' ? fillNumbers(v, m, l as Lang) : v]));
};

/** The step's text without its title repeated at its start (as core/stories.ts stepBody). */
const body = (text: Txt, title: Txt): Txt => {
  if (!text || typeof text === 'string' || !title || typeof title === 'string') return text;
  return Object.fromEntries(Object.entries(text).map(([l, v]) => {
    const tl = (title as Obj)[l];
    if (typeof tl !== 'string' || !tl || typeof v !== 'string') return [l, v];
    // "A sea of sound" and "The sea of sound: ..." are the same words: the article in front does not count
    const words = tl.replace(/^(?:an?|the)\s+/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rest = v.replace(new RegExp(`^(?:(?:an?|the)\\s+)?${words}\\s*[:.,·\\-]\\s+(?=\\S)`, 'i'), '');
    return [l, rest === v ? v : rest.charAt(0).toUpperCase() + rest.slice(1)];
  }));
};

/** The credit lines of a step's credit keys in one language (a key the place does not have reads as itself). */
const credit = (keys: unknown, lang: Lang, credits: Record<string, unknown> | undefined): string[] =>
  (Array.isArray(keys) ? (keys as string[]) : [])
    .map((k) => { const c = credits?.[k] as Obj | string | undefined; return (typeof c === 'object' ? c?.[lang] ?? c?.en : undefined) ?? c ?? k; })
    .filter((x): x is string => typeof x === 'string');

/** The clip's text on the frame: a story told in short lines says each line from its second in the step to the next
 *  line (or its own end); the others show the step's short sentence; the source line last. */
function overlay(s: Obj, st: Obj, dur: number, ctx: PageContext): Obj[] {
  const out: Obj[] = [];
  const clip = s.clip as Obj | undefined;
  if (clip?.text === 'short' && Array.isArray(st.short) && st.short.length) {
    const lines = st.short as { text: Txt; sub?: Txt; at?: number; to?: number }[];
    const ats = lines.map((ln, j) => Math.min(ln.at ?? (j * dur) / lines.length, Math.max(0, dur - 0.5)));
    lines.forEach((ln, j) => {
      const start = ats[j]!, end = Math.min(ln.to ?? Infinity, ats[j + 1] ?? dur);
      const at = { ...(start > 0 ? { start: +start.toFixed(2) } : {}), ...(end < dur ? { end: +end.toFixed(2) } : {}) };
      out.push({ kind: j === 0 ? 'headline' : 'line', text: fill(j === 0 ? body(ln.text, st.title as Txt) : ln.text, ctx.manifest), ...at });
      if (ln.sub) out.push({ kind: 'line', text: fill(ln.sub, ctx.manifest), ...at });
    });
  } else {
    const sub = fill(body(st.sub as Txt, st.title as Txt), ctx.manifest);
    if (sub) out.push({ kind: 'headline', text: sub });
  }
  const en = credit(st.credits, 'en', ctx.place.credits).join('; '), ro = credit(st.credits, 'ro', ctx.place.credits).join('; ');
  if (en) out.push({ kind: 'source', text: { en: `Source: ${en}`, ro: `Sursa: ${ro}` } });
  return out;
}

function step(s: Obj, st: Obj, ctx: PageContext): Obj {
  const dur = (st.duration as number | undefined) ?? 6;
  const lines = overlay(s, st, dur, ctx);
  // the step's effects, kept whole (an effect reads its own name here); a "no legend" note as one neutral sentence
  const fx = st.fx as Obj | undefined;
  return {
    camera: camera(st.cam as number[]), duration: dur, ...(st.fly ? { flight: st.fly } : {}),
    title: fill((st.title ?? s.title) as Txt, ctx.manifest), text: fill(body(st.text as Txt, st.title as Txt), ctx.manifest),
    ...(lines.length ? { 'x-overlay': lines } : {}),
    ...(st.clip === false ? { 'x-video': false } : {}),
    ...(fx ? { 'x-effects': typeof fx.legendNone === 'string' ? { ...fx, legendNone: LEGEND_NONE } : fx } : {}),
    // a note on why a camera turn goes one way (`reversal`) is not read by the player and stays out
    ...Object.fromEntries(Object.keys(st).filter((k) => !KNOWN.has(k) && k !== 'fx' && k !== 'reversal').map((k) => [`x-${k}`, st[k]])),
    'x-modules': [...new Set((st.modules ?? s.modules ?? []) as string[])],
  };
}

/** The story as the Map Stories page reads it (the examples' built stories/<place>/<id>.story.json, without the steps'
 *  `layers`). */
export function storyToPage(story: Story, ctx: PageContext): PageStory {
  const s = story as unknown as Obj;
  const steps = (s.steps as Obj[]).map((st) => step(s, st, ctx));
  for (const [i, patch] of Object.entries(ctx.overrides ?? {})) if (steps[+i]) Object.assign(steps[+i]!, patch);
  // every module the story names, its own then its steps', in that order
  const modules = new Set<string>((s.modules ?? []) as string[]);
  for (const st of s.steps as Obj[]) for (const m of (st.modules ?? []) as string[]) modules.add(m);
  // the clip's music: the file's name under music/, its credit, its licence without where its proof is kept
  const clip = s.clip as Obj | undefined, mu = clip?.music as { file?: string; credit?: string; license?: string } | undefined;
  const audio = mu?.file ? { src: `music/${mu.file.split('/').pop()}`, credit: mu.credit ?? '', license: (mu.license ?? '').replace(/;\s*(?:in YouTube Content ID:|certificate in ).*$/, '') } : null;
  const out = {
    $schema: 'https://orizont3d.com/schemas/story/v1.json', version: 1, id: s.id, title: fill(s.title as Txt, ctx.manifest),
    'x-layers': 'after-flight', 'x-place': ctx.place.id, 'x-theme': s.theme ?? null, ...(audio ? { 'x-audio': audio } : {}), 'x-modules': [...modules],
    ...Object.fromEntries(STORY_KEYS.filter((k) => s[k] !== undefined).map((k) => [`x-${k}`, s[k]])),
    ...(clip ? { 'x-clip': Object.fromEntries(Object.entries(clip).filter(([k]) => k !== 'music')) } : {}),
    steps,
  };
  // as the file is read: a fresh copy, nothing shared with the app's story, no undefined value
  return JSON.parse(JSON.stringify(out)) as PageStory;
}
