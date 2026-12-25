// "date on screen" gate of the public build. A published story must not say "now / today / this afternoon / right now
// / in the next days" next to numbers whose data was extracted more than 7 days ago, and must not carry a running
// legal term (a pending count, or a limit in days) without a dated sentence. REPORT mode by default: the hits are
// listed and the exit is 0 until the wording is decided; `--strict` turns the hits into a FAIL. Missing inputs
// (stories folder, story file, published list, data manifest of a layer a text reads) are always a FAIL. The rule is
// narrowed, the texts stay.
//  - A time word counts only when it stands next to a figure of the old layer: in the same clause (no . ; : · ( ) ? !
//    between them), with at most 2 words between when the word comes first ("Today there are {x}") and at most 1 when
//    it comes after ("{x} parks today"). "Now the people: {x}%" (a step's order) or "today's map ... the 1955 sheet"
//    (a comparison with the past, in another clause) no longer count.
//    date is the one of the layer's figures (its `stats.as_of`, else the day it was extracted); another date is a hit.
//  - What still stands next to a figure after a look is listed, with the reason, in check-public-dates-exceptions.json
//    (matched on the exact text, so an edited text is read again); an exception that no longer matches is a FAIL.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const MAX_AGE_DAYS = 7;
/** Words that put a number "on today's date" (English, then Romanian with and without diacritics). */
export const TIME_WORDS = [
  /\bright now\b/i, /\bthis (?:afternoon|morning|evening)\b/i, /\btonight\b/i, /\bnext (?:few )?days\b/i, /\btoday\b/i, /\bnow\b/i,
  /\bacum\b/i, /\bast[aă]zi\b/i, /\bazi\b/i, /\b[iî]n acest moment\b/i, /\bdup[aă]-amiaz[aă] aceasta\b/i, /\b[iî]n zilele (?:urm[aă]toare|viitoare)\b/i,
];
/** Placeholder names that stand for a running legal term (a count still pending, a limit in days). */
export const LEGAL_RUNNING = /(?:^|[._])(?:pending|legal_limit_days)$/;
const PLACEHOLDER = /\{([a-z0-9_.-]+)\}/gi;
const LOCALES = ['en', 'ro'];

/** Every localised string of a story: { path, text }. A localised value is an object with an `en` or `ro` string. */
export function storyTexts(node, path = '', out = []) {
  if (Array.isArray(node)) node.forEach((v, i) => storyTexts(v, `${path}[${i}]`, out));
  else if (node && typeof node === 'object') {
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (LOCALES.includes(k) && typeof v === 'string') out.push({ path: `${path}.${k}`, text: v });
      else storyTexts(v, path ? `${path}.${k}` : k, out);
    }
  }
  return out;
}

/** Layer ids a text reads: the first segment of each {layer.key}. */
export function placeholderLayers(text) {
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1].split('.')[0]))];
}

/** The time words of a text, outside the placeholders (the key `year_a_n_now` is not the word "now"). */
export function timeWords(text) {
  const bare = text.replace(PLACEHOLDER, ' ');
  return TIME_WORDS.flatMap((re) => { const m = re.exec(bare); return m ? [m[0].toLowerCase()] : []; });
}

/** The clause marks a time word and a figure must not have between them to stand "next to" each other. */
const CLAUSE_BREAK = /[.;:·()?!…\n]/;
/** At most this many words between: the time word first ("Today there are {x}"), then after the figure ("{x} parks today"). */
export const NEAR_BEFORE = 2;
export const NEAR_AFTER = 1;
const wordsIn = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** The layers whose figure a time word stands next to, as { word, layer } pairs. The placeholders' own dots are
 * not clause marks: each is read as one token. */
export function nearTimeWords(text) {
  const marks = [];
  const bare = text.replace(PLACEHOLDER, (_, key) => { marks.push(key.split('.')[0]); return `\u0001${marks.length - 1}\u0001`; });
  const out = [];
  for (const re of TIME_WORDS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    for (const w of bare.matchAll(g)) {
      for (const p of bare.matchAll(/\u0001(\d+)\u0001/g)) {
        const before = w.index < p.index;
        const between = before ? bare.slice(w.index + w[0].length, p.index) : bare.slice(p.index + p[0].length, w.index);
        if (CLAUSE_BREAK.test(between)) continue;
        if (wordsIn(between.replace(/\u0001\d+\u0001/g, ' x ')) <= (before ? NEAR_BEFORE : NEAR_AFTER)) out.push({ word: w[0].toLowerCase(), layer: marks[Number(p[1])] });
      }
    }
  }
  return out;
}

const MONTHS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTHS_RO = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATED = [
  { re: /\bas of (\d{1,2}) ([A-Za-z]{3})[a-z]*\.? (\d{4})\b/g, months: MONTHS_EN },
  { re: /\bla (\d{1,2}) ([a-zăâîșț]{3})[a-zăâîșț]*\.? (\d{4})\b/gi, months: MONTHS_RO },
];
export function datedAs(text) {
  const out = [];
  for (const { re, months } of DATED) for (const m of text.matchAll(re)) {
    const mo = months.indexOf(m[2].toLowerCase());
    if (mo >= 0) out.push(`${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`);
  }
  return out;
}
/** The day a layer's figures stand for: its `stats.as_of`, else the day it was extracted. */
const dataDay = (entry) => (entry?.stats?.as_of ?? entry?.extracted ?? '').slice(0, 10);

export const ageDays = (extracted, today) => (Date.parse(`${today}T00:00:00Z`) - Date.parse(extracted)) / 86400000;

/** 1-based line of a string in the story's raw file, or 0 when it cannot be found. */
export function lineOf(raw, text, nth = 0) {
  const needle = JSON.stringify(text).slice(0, 80).replace(/"$/, '');
  let at = -1;
  for (let i = 0; i <= nth; i += 1) { at = raw.indexOf(needle, at + 1); if (at < 0) return 0; }
  return raw.slice(0, at).split('\n').length;
}

/**
 * Hits of one story. `manifest` maps a layer id to { extracted }. Throws when a layer a text reads has no manifest entry
 * or no `extracted` (an unknown age is not "fresh"). A hit: { id, path, line, kind, detail }.
 */
export function dateHits(id, story, raw, manifest, today) {
  const hits = [];
  const seen = new Map();
  for (const { path, text } of storyTexts(story)) {
    const nth = seen.get(text) ?? 0;
    seen.set(text, nth + 1);
    const layers = placeholderLayers(text);
    const legal = [...text.matchAll(PLACEHOLDER)].map((m) => m[1]).filter((p) => LEGAL_RUNNING.test(p));
    const near = nearTimeWords(text);
    if (legal.length) {
      // Dated with the day of the figures = not running; undated or dated otherwise = running
      const dates = datedAs(text), days = [...new Set(legal.map((p) => dataDay(manifest?.[p.split('.')[0]])))];
      const ok = dates.length > 0 && days.every((d) => d && dates.includes(d));
      if (!ok) hits.push({ id, path, line: lineOf(raw, text, nth), kind: 'legal term running', detail: `{${[...new Set(legal)].join('}, {')}}${dates.length ? `, dated ${dates.join(', ')} but the figures are of ${days.join(', ')}` : ''}` });
    }
    if (!near.length || !layers.length) continue;
    for (const l of new Set(near.map((n) => n.layer))) {
      const ex = manifest?.[l]?.extracted;
      if (!ex || Number.isNaN(Date.parse(ex))) throw new Error(`${id} ${path}: the text reads layer "${l}" and its manifest has no valid "extracted" date`);
      const age = ageDays(ex, today);
      const words = [...new Set(near.filter((n) => n.layer === l).map((n) => n.word))];
      if (age > MAX_AGE_DAYS) hits.push({ id, path, line: lineOf(raw, text, nth), kind: 'time word on old data', detail: `"${words.join('", "')}" with ${l} extracted ${ex.slice(0, 10)} (${Math.floor(age)} days)`, text });
    }
  }
  return collapseLocales(hits);
}

/** One hit per text, not per language: the EN and RO strings of the same place are the same finding (lists the EN line). */
export function collapseLocales(hits) {
  const out = new Map();
  for (const h of hits) {
    const key = `${h.id} ${h.path.replace(/\.(en|ro)$/, '')} ${h.kind} ${h.detail.replace(/"[^"]*"/, '')}`;
    if (!out.has(key)) out.set(key, { ...h, path: h.path.replace(/\.(en|ro)$/, '') });
  }
  return [...out.values()];
}

/**
 * Reads every published story and returns { stories, hits }. Throws on: an empty or missing published list, a missing
 * stories folder, a published story with no file, a place with no data manifest.
 */
export function scanPublished(published, storiesDir, dataDir, today) {
  if (!Array.isArray(published) || !published.length) throw new Error('the list of published stories is empty or missing (no input is not "nothing found")');
  if (!existsSync(storiesDir)) throw new Error(`${storiesDir} is missing`);
  const files = new Set(readdirSync(storiesDir));
  const manifests = {};
  const hits = [];
  for (const id of published) {
    if (!files.has(`${id}.json`)) throw new Error(`published story ${id} has no file in ${storiesDir}`);
    const raw = readFileSync(join(storiesDir, `${id}.json`), 'utf8');
    const story = JSON.parse(raw);
    const place = story.place;
    if (!place) throw new Error(`${id} has no "place"`);
    if (!(place in manifests)) {
      const mp = join(dataDir, place, 'manifest.json');
      if (!existsSync(mp)) throw new Error(`${mp} is missing: the age of the data of ${id} cannot be read`);
      manifests[place] = JSON.parse(readFileSync(mp, 'utf8'));
    }
    hits.push(...dateHits(id, story, raw, manifests[place], today));
  }
  return { stories: published.length, hits };
}

/** The hits looked at once and kept (check-public-dates-exceptions.json): an exception names the story, the path and
 * the exact text, with its reason. Returns the hits left, the ones excepted, and the exceptions that match no hit any
 * more (stale: the text changed or the hit is gone; the caller fails on them, so the list only shrinks). */
export function applyExceptions(hits, exceptions) {
  if (!Array.isArray(exceptions)) throw new Error('the exceptions list is missing or not a list');
  for (const e of exceptions) if (!e?.id || !e?.path || !e?.text || !e?.reason) throw new Error(`an exception without id, path, text or reason: ${JSON.stringify(e)}`);
  const key = (x) => `${x.id} ${x.path} ${x.text}`;
  const ex = new Set(exceptions.map(key));
  const used = new Set();
  const left = [], excepted = [];
  for (const h of hits) { if (h.text && ex.has(key(h))) { excepted.push(h); used.add(key(h)); } else left.push(h); }
  return { hits: left, excepted, stale: exceptions.filter((e) => !used.has(key(e))) };
}
