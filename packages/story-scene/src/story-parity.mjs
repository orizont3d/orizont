// SPDX-License-Identifier: Apache-2.0
// Story and Video from one story file: what a story asks for is drawn in both modes, or the difference is an approved
// exception (parity-exceptions.json), or a gap listed with its size (story-parity.json). Plain data in, findings out:
// the app's script reads its published stories and the renderers' sources, the test gives samples.
//   fail: a field no renderer reads (unknown); a panel the reading's map leaves out that the registry does not list; a
//         registry entry whose renderer no longer names its field; an exception the approved list does not hold; a
//         declared `modes` whose field is not an approved exception; more per-story branches in a renderer than its
//         baseline.
//   gaps: a Video element a published story uses that the reading does not draw (report mode lists them; block fails).

/** The fields of a story file, by where they sit: story.<k>, clip.<k>, step.<k>, fx.<k>, key.<k>, keyItem.<k>,
 *  legend.<t> (a row of the Video's spec legend). */
export function storyFields(story) {
  const out = new Map();
  const add = (f, where) => { if (!out.has(f)) out.set(f, new Set()); out.get(f).add(where); };
  for (const k of Object.keys(story ?? {})) add(`story.${k}`, 'story');
  for (const k of Object.keys(story?.clip ?? {})) add(`clip.${k}`, 'clip');
  (story?.steps ?? []).forEach((st, i) => {
    const at = `step ${i + 1}`;
    for (const k of Object.keys(st ?? {})) add(`step.${k}`, at);
    for (const k of Object.keys(st?.fx ?? {})) add(`fx.${k}`, at);
    if (st?.key && typeof st.key === 'object') {
      for (const k of Object.keys(st.key)) add(`key.${k}`, at);
      for (const it of st.key.items ?? []) for (const k of Object.keys(it ?? {})) add(`keyItem.${k}`, at);
    }
    for (const r of Array.isArray(st?.fx?.legend) ? st.fx.legend : []) if (r?.t) add(`legend.${r.t}`, at);
  });
  return out;
}

/** The elements that declare the modes they are drawn in (`modes: ["video"]`), as [field, modes, where]. */
export function declaredModes(story) {
  const out = [];
  (story?.steps ?? []).forEach((st, i) => {
    if (Array.isArray(st?.modes)) out.push([`step`, st.modes, `step ${i + 1}`]);
    for (const [k, v] of Object.entries(st ?? {})) if (v && typeof v === 'object' && Array.isArray(v.modes)) out.push([`step.${k}`, v.modes, `step ${i + 1}`]);
    for (const [k, v] of Object.entries(st?.fx ?? {})) if (v && typeof v === 'object' && Array.isArray(v.modes)) out.push([`fx.${k}`, v.modes, `step ${i + 1}`]);
  });
  return out;
}

/** The homes of the elements the reading draws with the Video's own code. */
const SHARED = new Set(['map', 'card', 'text']);
const name = (f) => f.slice(f.indexOf('.') + 1);
const mentions = (text, key) => new RegExp(`(^|[^\\w$])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w$]|$)`).test(text);

/** The lines of a renderer that pick a story, a day, a place or a theme by its name or number: a story's own code. */
export const BRANCH = [
  /\b(?:story|s|clip|raw|written)\??\.id\s*[!=]==?\s*['"`]/,
  /['"`]\d{2}-[a-z0-9-]+-(?:cluj|floresti)(?:-v\d+)?['"`]/,
  /\.day\s*(?:[<>]=?|[!=]==?)\s*\d+|\bday\s*(?:[<>]=?|[!=]==?)\s*\d+/,
  /\bplace(?:\.id)?\s*[!=]==?\s*['"`]/,
  /\btheme(?:\.id)?\s*[!=]==?\s*['"`]/,
  /\bfocus\s*===\s*['"`]/,
  /['"`](?:Cheile Turenilor|Mărișel|cluj-napoca|floresti|manhattan|baisoara)['"`]/,
];
/** Each per-story line of a renderer's source, as [line number, text]. Comments are not code. */
export function branchLines(text) {
  const out = [];
  text.split('\n').forEach((l, n) => {
    const code = l.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '').replace(/^\s*\/?\*.*$/, '');
    if (BRANCH.some((re) => re.test(code))) out.push([n + 1, l.trim().slice(0, 160)]);
  });
  return out;
}

/**
 * `stories`: [{ id, file }] (the story file as published); `registry`: story-parity.json (an entry's `reads`: the name
 * its renderer gives the field, when not its own); `approved`:
 * parity-exceptions.json; `sources`: { [file]: text } (every renderer's source: a field is read when one names it);
 * `elements`: the Video's elements (core/step-elements.ts STEP_ELEMENTS): those of home map, card and text are drawn in
 * the reading by the Video's own code; the fields of the others need an entry; `renderers`: the files scanned for per-story branches; `baseline`: { [file]: count }.
 */
export function storyParity({ stories, registry, approved, sources, elements = {}, renderers = [], baseline = {} }) {
  const fail = [], gaps = [], branches = [];
  const all = Object.values(sources).join('\n');
  const reg = registry.videoOnly ?? {};
  const allowed = new Map(Object.entries(approved.exceptions ?? {}).flatMap(([ex, e]) => (e.fields ?? []).map((f) => [f, ex])));
  // a field the shared code draws needs no entry; one the page draws itself (or leaves out) does
  const shared = new Set(Object.values(elements).filter((e) => SHARED.has(e.home)).flatMap((e) => e.fields));
  for (const [id, e] of Object.entries(elements)) if (!SHARED.has(e.home)) for (const f of e.fields) if (f.includes('.') && !reg[f] && !shared.has(f)) fail.push(`registry: ${f} (${id}) is left to the page (step-elements.ts, home "${e.home}") and story-parity.json does not say what draws it`);
  for (const f of Object.keys(reg)) if (shared.has(f) && reg[f].gap) fail.push(`registry: ${f} is a gap, yet step-elements.ts draws it in the reading`);
  // each entry says what draws it, and that renderer still names its field; each exception is in the approved list
  for (const [f, e] of Object.entries(reg)) {
    if (e.story) {
      const text = sources[e.story];
      if (text == null) fail.push(`registry: ${f} names ${e.story}, which is not a renderer's source`);
      else if (!mentions(text, e.reads ?? name(f))) fail.push(`registry: ${f} is said to be drawn by ${e.story}, which no longer names it`);
    } else if (e.exception) {
      if (allowed.get(f) !== e.exception) fail.push(`registry: ${f} is set as exception "${e.exception}", which the approved list does not hold for it`);
    } else if (!e.gap) fail.push(`registry: ${f} says neither what draws it in the reading, nor its exception, nor its gap`);
  }
  for (const { id, file } of stories) {
    for (const [f, where] of storyFields(file)) {
      const k = name(f);
      const tool = registry.tooling?.[f];
      if (!mentions(all, k) && !(tool && sources[tool] != null && mentions(sources[tool], k))) fail.push(`${id}: ${f} (${[...where].slice(0, 3).join(', ')}) is read by no renderer`);
      const e = reg[f];
      if (e?.gap) gaps.push({ field: f, size: e.gap, what: e.what, story: id, where: [...where] });
    }
    for (const [f, modes, where] of declaredModes(file)) {
      const ok = modes.every((m) => m === 'story' || m === 'video') && modes.length > 0;
      if (!ok) fail.push(`${id} ${where}: ${f} declares modes ${JSON.stringify(modes)} (only "story" and "video")`);
      else if (modes.length === 1 && !allowed.has(f)) fail.push(`${id} ${where}: ${f} is drawn in the ${modes[0]} only, and the approved exceptions do not allow it`);
    }
  }
  for (const file of renderers) {
    const lines = branchLines(sources[file] ?? '');
    for (const [n, l] of lines) branches.push(`${file}:${n}: ${l}`);
    const was = baseline[file] ?? 0;
    if (lines.length > was) fail.push(`${file}: ${lines.length} per-story branches, ${was} before; a story's own behavior goes into its story file`);
  }
  if (registry.mode === 'block') for (const g of gaps) fail.push(`${g.story}: ${g.field} is drawn in the Video, not in the reading (${g.what})`);
  return { fail, gaps, branches };
}
