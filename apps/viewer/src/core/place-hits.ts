// The place search finds streets, squares, parks and institutions as well as neighbourhoods. The gazetteer
// (`gazetteer.json`, one entry per OSM name: [name, lng, lat, kind], the same file the question box reads) becomes hits;
// the ranking puts an exact name first, then names that start with the text, then a word that starts with it, then the
// rest, and within a rank the kinds a resident looks for first. Diacritics and case never matter (the fold of core/ask.ts).
// The words said to a screen reader and the caption of a printed map are here too, in both languages. Pure.
import { fold, type Entry } from './ask';
import type { Lang } from './types';

/** The shape the place search flies to (ui/PlaceSearch.tsx `Hit` is the same). */
export interface PlaceHit { id: string; name: string; kind: string; lng: number; lat: number; zoom: number; place?: string }

/** The gazetteer's kinds, in the order a search prefers them, with their words and the zoom that frames them. */
export const GAZETTEER_KINDS: Record<string, { rank: number; zoom: number; label: Record<Lang, string> }> = {
  square: { rank: 0, zoom: 17, label: { ro: 'piață', en: 'square' } },
  sight: { rank: 1, zoom: 17, label: { ro: 'obiectiv', en: 'sight' } },
  park: { rank: 2, zoom: 15.5, label: { ro: 'parc', en: 'park' } },
  station: { rank: 3, zoom: 16.5, label: { ro: 'stație', en: 'station' } },
  hill: { rank: 4, zoom: 14.5, label: { ro: 'deal', en: 'hill' } },
  place: { rank: 5, zoom: 15, label: { ro: 'loc', en: 'place' } },
  institution: { rank: 6, zoom: 17, label: { ro: 'instituție', en: 'institution' } },
  street: { rank: 7, zoom: 16, label: { ro: 'stradă', en: 'street' } },
};

/** The kind word of a hit in the language ("street" / "stradă"), or null for a kind the gazetteer does not have. */
export const kindWord = (kind: string, lang: Lang): string | null => GAZETTEER_KINDS[kind.replace(/^gz-/, '')]?.label[lang] ?? null;

/** The gazetteer's entries as hits. An entry without a usable name or coordinates is dropped, never placed at 0, 0; a kind
 *  the list does not know is kept as a plain place (the name is real, only its type is not). */
export function gazetteerHits(entries: Entry[]): PlaceHit[] {
  const out: PlaceHit[] = [];
  entries.forEach(([name, lng, lat, kind], i) => {
    if (typeof name !== 'string' || !name.trim() || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
    const k = GAZETTEER_KINDS[kind] ? kind : 'place';
    out.push({ id: `gz/${i}`, name: name.trim(), kind: `gz-${k}`, lng, lat, zoom: GAZETTEER_KINDS[k].zoom });
  });
  return out;
}

/** 0 the whole name, 1 starts with the text, 2 a word starts with it, 3 it is somewhere inside, null no match. */
export function matchRank(name: string, query: string): number | null {
  const n = fold(name), q = fold(query);
  if (q.length < 1) return null;
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.split(' ').some((w) => w.startsWith(q)) || n.includes(` ${q}`)) return 2;
  return n.includes(q) ? 3 : null;
}

const kindRank = (kind: string) => GAZETTEER_KINDS[kind.replace(/^gz-/, '')]?.rank ?? 99;

/** The best `max` hits for the text: by match rank, then kind, then the shorter name (the likelier one), then the
 *  name; the same name of the same kind appears once (a long street is one entry in the source, but two files may repeat it). */
export function rankHits(query: string, hits: PlaceHit[], max = 8): PlaceHit[] {
  const scored = hits.flatMap((h) => { const r = matchRank(h.name, query); return r === null ? [] : [{ h, r }]; });
  scored.sort((a, b) => a.r - b.r || kindRank(a.h.kind) - kindRank(b.h.kind) || a.h.name.length - b.h.name.length || a.h.name.localeCompare(b.h.name));
  const seen = new Set<string>();
  const out: PlaceHit[] = [];
  for (const { h } of scored) {
    const key = `${fold(h.name)}|${h.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(h);
    if (out.length >= max) break;
  }
  return out;
}

/** What a screen reader hears when the list changes (a polite status, said once after the typing stops). */
export function resultsSaid(count: number, query: string, lang: Lang): string {
  const q = query.trim();
  if (lang === 'ro') return count === 0 ? `Niciun rezultat pentru „${q}”` : count === 1 ? 'Un rezultat' : `${count} rezultate`;
  return count === 0 ? `No results for "${q}"` : count === 1 ? 'One result' : `${count} results`;
}

/** The caption of a printed map of one found place (the place report's cover): the name, its kind and the source. */
export function printCaption(hit: PlaceHit, lang: Lang): string {
  const kind = kindWord(hit.kind, lang);
  const credit = lang === 'ro' ? 'Date: contribuitorii OpenStreetMap' : 'Data: OpenStreetMap contributors';
  return `${hit.name}${kind ? ` (${kind})` : ''}. ${credit}`;
}
