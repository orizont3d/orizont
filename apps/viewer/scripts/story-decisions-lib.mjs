// That file is a working file: beside each quote it keeps where the quote comes from, who confirmed it, the day
// sheet's older line. The app gets an ALLOW-LIST of it, picked at build time (scripts/story-decisions-plugin.ts): per
// published story, the day and the decision in each language, nothing else. Plain JavaScript, so the dist check
// (scripts/check-public-decisions.mjs) runs it under Node as it is.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

/** The only fields of a day the app receives (decision: en and ro, each a string or null). */
export const PICKED_FIELDS = ['day', 'decision.en', 'decision.ro'];

const text = (v) => (typeof v === 'string' && v.trim() ? v : null);

/** The story a day belongs to: the story its place is read from (`atFrom.story`, e.g. stories/01-copacii-cluj.json).
 *  `idOf` turns that file into the story's id (its `id` field); the file name without .json when it gives none. */
export function storyOfDay(d, idOf = () => null) {
  const file = d?.atFrom?.story;
  if (typeof file !== 'string' || !file) return null;
  return idOf(file) ?? basename(file).replace(/\.json$/, '');
}

/** Pure. A day with no text in either language is left out. */
export function pickDecisions(data, published, idOf) {
  const out = {};
  const allowed = new Set(published);
  for (const d of Array.isArray(data?.days) ? data.days : []) {
    if (d?.status !== 'posted' || d.confirmed !== true || !Number.isInteger(d.day)) continue;
    const id = storyOfDay(d, idOf);
    if (!id || !allowed.has(id)) continue;
    const en = text(d.decision?.en), ro = text(d.decision?.ro);
    if (!en && !ro) continue;
    out[id] = { day: d.day, decision: { en, ro } };
  }
  return out;
}

/** The story id of a story file (relative to `root`), from its `id` field; null when it cannot be read. */
export function storyIdReader(root, storiesDir = join(root, 'stories')) {
  return (file) => { try { const id = JSON.parse(readFileSync(file.startsWith('stories/') ? join(storiesDir, file.slice('stories/'.length)) : join(root, file), 'utf8')).id; return typeof id === 'string' && id ? id : null; } catch { return null; } };
}

/** Fields of a day that are not picked but not internal either: the challenge (the story's own, already public), the
 *  short map label, the place (numbers), and the story file and field the place is read from (the story's own path
 *  and the step's `cam` / `fx` names, in the bundle by right). */
export const NOT_SCANNED = ['challenge', 'label', 'at', 'atFrom.story', 'atFrom.field'];

/** Every string of a day that is internal (its sources, notes, status words, the sheet's line, the TODO), with the
 *  field it sits in: what must never reach the public build. Strings shorter than 8 characters are too common to scan
 *  for and are left out, and so is a string that is a part of a picked text; the field names of INTERNAL_MARKERS are
 *  scanned instead. */
export function internalValues(data) {
  const out = [];
  const days = Array.isArray(data?.days) ? data.days : [];
  const picked = days.flatMap((d) => [d?.decision?.en, d?.decision?.ro]).filter((x) => typeof x === 'string');
  const walk = (v, path) => {
    if (NOT_SCANNED.includes(path.replace(/^day \d+: /, ''))) return;
    if (typeof v === 'string') { if (v.length >= 8 && !picked.some((p) => p.includes(v))) out.push({ field: path, value: v }); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  for (const d of days) {
    for (const [k, v] of Object.entries(d ?? {})) if (k !== 'day' && k !== 'decision') walk(v, `day ${d.day}: ${k}`);
  }
  if (typeof data?.note === 'string') out.push({ field: 'note', value: data.note });
  return out;
}

export const INTERNAL_MARKERS = ['confirmedNote', 'labelNote', 'sheetChallenge', 'ALEGERI-UMANE', 'NOTE-SCURTE'];

/** The forms a string can take in a built file: as it is, and JSON-escaped (a quote, a backslash, a newline). */
const forms = (s) => [...new Set([s, JSON.stringify(s).slice(1, -1)])];
const inAny = (files, s) => Object.keys(files).filter((f) => forms(s).some((x) => files[f].includes(x)));

/** The check of a built folder (`files`: path -> text). Pure.
 *  - leaks: an internal value of the decisions file (its sources, notes, the sheet's line) or an internal field name in a file;
 *  - unshipped: the decision of a day whose story is not in `shipped` found in a file;
 *  - missing: a picked decision of a shipped story that is in no file (the table did not reach the build).
 *  `values`: how many internal values were scanned (0 is a failure: the rule would read nothing). */
export function decisionProblems(files, data, shipped, idOf) {
  const leaks = [], unshipped = [], missing = [];
  const values = internalValues(data);
  for (const { field, value } of values) { const at = inAny(files, value); if (at.length) leaks.push(`${field} (${JSON.stringify(value.slice(0, 60))}) in ${at.slice(0, 3).join(', ')}`); }
  for (const m of INTERNAL_MARKERS) { const at = inAny(files, m); if (at.length) leaks.push(`${m} in ${at.slice(0, 3).join(', ')}`); }
  const picked = pickDecisions(data, shipped, idOf);
  const pickedTexts = new Set(Object.values(picked).flatMap((p) => [p.decision.en, p.decision.ro]).filter(Boolean));
  for (const d of Array.isArray(data?.days) ? data.days : []) {
    const id = storyOfDay(d, idOf);
    if (id && picked[id]?.day === d.day) continue;
    for (const lang of ['en', 'ro']) {
      const s = d?.decision?.[lang];
      if (typeof s !== 'string' || pickedTexts.has(s)) continue;
      const at = inAny(files, s);
      if (at.length) unshipped.push(`day ${d.day} (${id ?? 'no story'}) ${lang} in ${at.slice(0, 3).join(', ')}`);
    }
  }
  for (const [id, p] of Object.entries(picked)) for (const lang of ['en', 'ro']) {
    const s = p.decision[lang];
    if (s && !inAny(files, s).length) missing.push(`${id} ${lang}`);
  }
  return { leaks, unshipped, missing, values: values.length, picked: Object.keys(picked).length };
}
