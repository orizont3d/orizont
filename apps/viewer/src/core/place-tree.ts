// The place list as a hierarchy, country > region > place: United States > New York > Manhattan, Romania > the NUTS-2
// development region > the city. Data-driven: the country and `adminRegion` of each places/<id>/place.json, the region
// names from core/admin-regions.json (scripts/place-regions.mjs, from GISCO and the FIPS codes). In the new layout the
// list shows ONLY the places of PUBLIC_PLACES_IN_LIST for now; every other place still opens from its link
// (?place=cluj-napoca). Pure.
import REGIONS from './admin-regions.json';
import type { Lang, Place } from './types';
import { PUBLIC } from './public-build';

/** The places the public list shows (in this order first). Extend it to show more; links open every place anyway. */
export const PUBLIC_PLACES_IN_LIST: readonly string[] = ['manhattan'];

/** Country names (ISO 3166-1 alpha-2), for the countries the places use. */
const COUNTRIES: Record<string, Record<Lang, string>> = {
  US: { en: 'United States', ro: 'Statele Unite' },
  RO: { en: 'Romania', ro: 'România' },
  GB: { en: 'United Kingdom', ro: 'Regatul Unit' },
};
const REGION_NAMES = REGIONS as Record<string, { name: string }>;

export interface TreePlace { id: string; name: string }
export interface TreeRegion { id: string; name: string; places: TreePlace[] }
export interface TreeCountry { id: string; name: string; regions: TreeRegion[]; count: number }

const unknownRegion: Record<Lang, string> = { en: 'Region not set', ro: 'Regiune nestabilită' };

/** The places a list shows: the public ones (in their order), and the place open now when a link brought another one. */
/** A city of the list is a place of type "oras"; the zones a published story uses (cheile-aiudului, floresti,
 *  imprejurimi-cluj, romania) stay in the build and open from their stories, never listed. */
export const isListedCity = (p: Place) => (p as Place & { type?: string }).type === 'oras';
/** The public build's list: the cities, by their Romanian name. */
export const publicCityIds = (all: Place[]): string[] => all.filter(isListedCity).sort((a, b) => a.name.ro.localeCompare(b.name.ro, 'ro')).map((p) => p.id);

export function listedPlaces(all: Place[], current?: string, publicIds: readonly string[] = PUBLIC ? publicCityIds(all) : PUBLIC_PLACES_IN_LIST): Place[] {
  const byId = new Map(all.map((p) => [p.id, p]));
  const ids = [...publicIds, ...(current && !publicIds.includes(current) ? [current] : [])];
  return ids.map((id) => byId.get(id)).filter((p): p is Place => !!p);
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The tree of `places`: countries in the order their first place comes (so the first public place leads), regions
 *  in the same way, places in the given order. `filter` keeps a place when its name, its region's or its country's
 *  name contains the words (accents ignored). */
export function placeTree(places: Place[], lang: Lang, filter = ''): TreeCountry[] {
  const f = fold(filter.trim());
  const out: TreeCountry[] = [];
  for (const p of places) {
    const cName = COUNTRIES[p.country]?.[lang] ?? p.country;
    const rId = p.adminRegion ?? `${p.country}-?`;
    const rName = (p.adminRegion && REGION_NAMES[p.adminRegion]?.name) || unknownRegion[lang];
    const name = p.name[lang];
    if (f && ![name, rName, cName].some((s) => fold(s).includes(f))) continue;
    let c = out.find((x) => x.id === p.country);
    if (!c) { c = { id: p.country, name: cName, regions: [], count: 0 }; out.push(c); }
    let r = c.regions.find((x) => x.id === rId);
    if (!r) { r = { id: rId, name: rName, places: [] }; c.regions.push(r); }
    r.places.push({ id: p.id, name });
    c.count += 1;
  }
  return out;
}

/** The places without a region (said in the report; the list puts them under "Region not set"). */
export const placesWithoutRegion = (places: Place[]) => places.filter((p) => !p.adminRegion).map((p) => p.id);
