// The place card's free-knowledge sources: the Wikipedia article nearest a point (its summary, unchanged, CC BY-SA
// 4.0 with attribution and link), the Wikidata item behind it (description and inception, CC0) and the Commons file
// of its picture (author and licence from the file's own metadata). Pure: URL builders and readers of the public
// APIs' JSON; the fetching (with cache, timeout and no blocking of the map) lives in ui/place-card-data.ts.
import type { Lang } from './types';

export const geosearchUrl = (lang: Lang, lng: number, lat: number, radius = 250) =>
  `https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat.toFixed(5)}%7C${lng.toFixed(5)}&gsradius=${radius}&gslimit=5&format=json&origin=*`;
export const summaryUrl = (lang: Lang, title: string) => `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`;
export const entityUrl = (q: string) => `https://www.wikidata.org/wiki/Special:EntityData/${q}.json`;
export const commonsUrl = (file: string) =>
  `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(`File:${file}`)}&prop=imageinfo&iiprop=extmetadata%7Curl&iiurlwidth=480&format=json&origin=*`;

export interface Nearby { title: string; dist: number }
/** The nearest article of a geosearch answer, or null. */
export function readGeosearch(json: unknown): Nearby | null {
  const list = (json as { query?: { geosearch?: { title: string; dist: number }[] } })?.query?.geosearch ?? [];
  const best = [...list].sort((a, b) => a.dist - b.dist)[0];
  return best ? { title: best.title, dist: Math.round(best.dist) } : null;
}

export interface Summary { title: string; extract: string; description: string | null; url: string; qid: string | null; file: string | null; lang: string }
/** A REST summary: the text as Wikipedia gives it (never edited here), the page link, the Wikidata id and the picture's
 *  Commons file name (null for a picture that is not on Commons, e.g. a local fair-use file). */
export function readSummary(json: unknown): Summary | null {
  const s = json as { type?: string; title?: string; extract?: string; description?: string; wikibase_item?: string; lang?: string; content_urls?: { desktop?: { page?: string } }; thumbnail?: { source?: string }; originalimage?: { source?: string } };
  if (!s?.title || !s.extract || s.type === 'disambiguation') return null;
  return { title: s.title, extract: s.extract, description: s.description ?? null, url: s.content_urls?.desktop?.page ?? '', qid: s.wikibase_item ?? null, file: commonsFile(s.originalimage?.source ?? s.thumbnail?.source), lang: s.lang ?? '' };
}

/** "…/wikipedia/commons/thumb/a/ab/Name.jpg/320px-Name.jpg" or "…/wikipedia/commons/a/ab/Name.jpg" -> "Name.jpg". */
export function commonsFile(src: string | undefined): string | null {
  const m = src && /\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/.exec(src);
  return m ? decodeURIComponent(m[1]) : null;
}

export interface Picture { thumb: string; page: string; author: string | null; licence: string | null; licenceUrl: string | null }
const ENTITIES: Record<string, string> = { amp: '&', quot: '"', '#39': "'", apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const strip = (html: string | undefined) => (html ? html.replace(/<[^>]*>/g, '').replace(/&(amp|quot|#39|apos|lt|gt|nbsp);/g, (_, e: string) => ENTITIES[e]).replace(/\s+/g, ' ').trim() || null : null);
/** A Commons file's thumbnail, page, author and licence (from its extmetadata); null without a thumbnail. */
export function readCommons(json: unknown): Picture | null {
  const pages = (json as { query?: { pages?: Record<string, { imageinfo?: { thumburl?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }[] }> } })?.query?.pages ?? {};
  const info = Object.values(pages)[0]?.imageinfo?.[0];
  if (!info?.thumburl) return null;
  const meta = info.extmetadata ?? {};
  return { thumb: info.thumburl, page: info.descriptionurl ?? '', author: strip(meta.Artist?.value), licence: strip(meta.LicenseShortName?.value), licenceUrl: meta.LicenseUrl?.value ?? null };
}

/** The level of a Commons file from its own licence name (`LicenseShortName`): A a Creative Commons or public-domain
 *  name, B a non-commercial one (NC), D no licence named or one we do not know. The place card shows a photo only at A:
 *  with no licence, an NC one or an unknown one the file is not used (null over wrong). */
export function pictureTier(licence: string | null | undefined): 'A' | 'B' | 'D' {
  if (!licence) return 'D';
  if (/(^|[-\s])NC([-\s]|$)/i.test(licence)) return 'B';
  return /^(CC[\s-]|CC0|Public domain|PD\b|PDM)/i.test(licence.trim()) ? 'A' : 'D';
}
/** The picture when it may be shown (level A), else null. */
export const usablePicture = (p: Picture | null): Picture | null => (p && pictureTier(p.licence) === 'A' ? p : null);

export interface Item { description: string | null; inception: number | null }
/** A Wikidata item: its description in the language (or English) and the year of its inception (P571), if any. */
export function readEntity(json: unknown, q: string, lang: Lang): Item | null {
  const e = (json as { entities?: Record<string, { descriptions?: Record<string, { value: string }>; claims?: Record<string, { mainsnak?: { datavalue?: { value?: { time?: string } } } }[]> }> })?.entities?.[q];
  if (!e) return null;
  const time = e.claims?.P571?.[0]?.mainsnak?.datavalue?.value?.time;
  const year = time ? /^([+-]\d+)-/.exec(time)?.[1] : undefined;
  return { description: e.descriptions?.[lang]?.value ?? e.descriptions?.en?.value ?? null, inception: year ? Number(year) : null };
}
