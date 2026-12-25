// The text typed in the question field goes to the GraphQL endpoint (`/graphql`, the dev server proxies it to the
// query service on 127.0.0.1:8787), which reads it by fixed rules and queries the place's data. Two modes:
// - live: the app with the service running (fetch POST /graphql);
// - recorded: a saved response, data/<place>/ask-fixtures/<key>.json (written by the service's --record), so the clip,
//   its export and the tests never depend on a running server. The key ties the answer to the data it was given on:
//   sha1(fold(question) + "|" + dataVersion), dataVersion = the first 16 hex digits of sha256 over the manifest's file
//   hashes of the layers the answer reads (DATA_LAYERS, see dataVersion). A recorded answer whose dataVersion is not
//   the current manifest's is refused (a clip never shows stale numbers).
// Nothing is guessed on either side: a question the service cannot read comes back with `unknown` filled.
import type { GeoJSON } from 'geojson';
import type { Lang } from './types';
import type { Manifest } from '@orizont3d/data/manifest';
import { fold } from './ask';

// The place (the service answers for several), the person's location (only after the person allowed it, for "near
// me") and the map's centre (for "here"); the intent, the answer in one sentence and the nearest one's route.
export const ASK_QUERY = `query Ask($q: String!, $lang: String, $place: String, $me: LonLat, $here: LonLat) {
  ask(question: $q, lang: $lang, place: $place, me: $me, here: $here) {
    question
    parsed { place { name lon lat osmId } layer mode minutes meters fragments { text start end role } intent condition at tags preset }
    count countCircle countWalk features zone rings circle route unknown intent sentence
    steps { rule detail }
    sources { name licence }
    query
    suggestions { text role options }
  }
}`;

export const PLACES_QUERY = `query Places($s: String!, $limit: Int) { places(search: $s, limit: $limit) { name lon lat kind } }`;

export type FragmentRole = 'place' | 'what' | 'distance' | 'unknown';
export interface Fragment { text: string; start: number; end: number; role: FragmentRole }
export interface AskAnswer {
  question: string;
  parsed: { place: { name: string; lon: number; lat: number; osmId?: string | null } | null; layer: string | null; mode: string | null; minutes: number | null; meters: number | null; fragments: Fragment[];
    /** Count | list | exists | nearest; a condition heard but not modelled; 'me' / 'here'; the OSM tags read and their
     * iD preset. */
    intent?: string | null; condition?: string | null; at?: string | null; tags?: string[] | null; preset?: string | null } | null;
  count: number | null; countCircle: number | null; countWalk: number | null;
  /** GeoJSON, as strings. */
  features: string | null; zone: string | null; circle: string | null;
  /** The walk's rings (half, the limit, one and a half of the minutes), a FeatureCollection; absent in older recordings. */
  rings?: string | null;
  unknown: string[] | null;
  steps: { rule: string; detail: string }[] | null;
  sources: { name: string; licence: string }[] | null;
  /** The query the service ran, shown as "how it got it". */
  query: string | null;
  /** For a part not understood, the closest names / kinds (offered, never picked). */
  suggestions?: { text: string; role: string; options: string[] }[] | null;
  /** The intent, the answer in one sentence in the question's language, the nearest one's walking route (GeoJSON). */
  intent?: string | null; sentence?: string | null; route?: string | null;
}
export interface PlaceHit { name: string; lon: number; lat: number; kind: string }

export const ENDPOINT: string = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_ASK_ENDPOINT) || '/graphql';
export interface AskWhere { place?: string; me?: { lon: number; lat: number } | null; here?: { lon: number; lat: number } | null }

/** The layers an answer reads: a change in any of their files changes the data version. */
export const DATA_LAYERS = ['school-walk', 'services', 'gazetteer'] as const;

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** The text the data version is the hash of: "school-walk=<h>;services=<h>,<h>,<h>;gazetteer=<h>" (each layer's file
 *  hashes in the manifest, by file name); null when a layer is missing (then no recorded answer is used). */
export function dataVersionText(m: Manifest | null): string | null {
  const parts: string[] = [];
  for (const l of DATA_LAYERS) {
    const files = (m as unknown as Record<string, { files?: Record<string, string> }> | null)?.[l]?.files;
    if (!files || !Object.keys(files).length) return null;
    parts.push(`${l}=${Object.keys(files).sort().map((k) => files[k]).join(',')}`);
  }
  return parts.join(';');
}
export async function dataVersion(m: Manifest | null): Promise<string | null> {
  const t = dataVersionText(m);
  return t === null ? null : hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))).slice(0, 16);
}

/** The recorded response's file key for a question on a data version (the service's --record names it the same). */
export async function fixtureKey(question: string, version: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${fold(question)}|${version}`)));
}

export const fixturePath = (placeId: string, key: string) => `data/${placeId}/ask-fixtures/${key}.json`;

/** A GraphQL response's `data.<field>`, or the reason it is missing. */
export function readGraphQL<T>(body: unknown, field: string): { ok: true; value: T } | { ok: false; error: string } {
  const b = body as { data?: Record<string, unknown> | null; errors?: { message?: string }[] } | null;
  if (b?.errors?.length) return { ok: false, error: b.errors.map((e) => e.message ?? 'error').join('; ') };
  const v = b?.data?.[field];
  return v === undefined || v === null ? { ok: false, error: `no ${field} in the response` } : { ok: true, value: v as T };
}

async function post<T>(query: string, variables: Record<string, unknown>, field: string, signal?: AbortSignal, f: typeof fetch = fetch) {
  const r = await f(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal });
  if (!r.ok) return { ok: false as const, error: `HTTP ${r.status}` };
  return readGraphQL<T>(await r.json(), field);
}

/** A live answer waits at most this long, then the recorded answer and the local rule take over. */
/** The longest question the service takes (server/ask.py). */
export const MAX_QUESTION = 200;
export const LIVE_TIMEOUT_MS = 8000;
/** Live: ask the service. Never throws: a service that is down, too slow (`timeoutMs`) or aborted (`signal`, the
 *  newer question's) is `{ ok: false }`. */
export async function askLive(question: string, lang: Lang, signal?: AbortSignal, f: typeof fetch = fetch, timeoutMs = LIVE_TIMEOUT_MS, where: AskWhere = {}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const s = signal ? AbortSignal.any([signal, timeout]) : timeout;
  // the person's location goes only with a question that needs it (the service reads it only for "near me")
  const vars: Record<string, unknown> = { q: question, lang, place: where.place ?? null, here: where.here ?? null, me: where.me ?? null };
  try { return await post<AskAnswer>(ASK_QUERY, vars, 'ask', s, f); }
  catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
}

/** Live: the gazetteer's names for search-as-you-type. Empty when the service is down. */
export async function placesLive(search: string, limit = 6, signal?: AbortSignal, f: typeof fetch = fetch): Promise<PlaceHit[]> {
  try { const r = await post<PlaceHit[]>(PLACES_QUERY, { s: search, limit }, 'places', signal, f); return r.ok ? r.value : []; }
  catch { return []; }
}

/** Recorded: the saved response for a question on the manifest's data, or why there is none: no data version, no
 *  file, or a file recorded on other data (refused: never stale numbers). The file holds the GraphQL body
 *  ({ data: { ask }, extensions: { dataVersion } }). */
export async function askRecordedOr(placeId: string, question: string, manifest: Manifest | null, load: (path: string) => Promise<unknown>): Promise<{ ok: true; value: AskAnswer; version: string } | { ok: false; error: 'no-version' | 'no-file' | 'stale' | 'unreadable' }> {
  const version = await dataVersion(manifest);
  if (!version) return { ok: false, error: 'no-version' };
  const body = await load(fixturePath(placeId, await fixtureKey(question, version))) as { extensions?: { dataVersion?: string } } | null;
  if (!body) return { ok: false, error: 'no-file' };
  if (body.extensions?.dataVersion !== version) return { ok: false, error: 'stale' };
  const r = readGraphQL<AskAnswer>(body, 'ask');
  return r.ok ? { ok: true, value: r.value, version } : { ok: false, error: 'unreadable' };
}
export async function askRecorded(placeId: string, question: string, manifest: Manifest | null, load: (path: string) => Promise<unknown>): Promise<AskAnswer | null> {
  const r = await askRecordedOr(placeId, question, manifest, load);
  return r.ok ? r.value : null;
}

/** GeoJSON in a string field, parsed; null when absent or unreadable. */
export function geo<T = GeoJSON>(s: string | null | undefined): T | null {
  if (!s) return null;
  try { return JSON.parse(s) as T; } catch { return null; }
}


/** The question with its fragments marked (the service's), as spans for the panel. */
export function marked(q: string, frags: { start: number; end: number; role: string }[]): { text: string; role: string | null }[] {
  const out: { text: string; role: string | null }[] = []; let i = 0;
  for (const f of [...frags].sort((a, b) => a.start - b.start)) { if (f.start < i) continue; if (f.start > i) out.push({ text: q.slice(i, f.start), role: null }); out.push({ text: q.slice(f.start, f.end), role: f.role }); i = f.end; }
  if (i < q.length) out.push({ text: q.slice(i), role: null });
  return out;
}
