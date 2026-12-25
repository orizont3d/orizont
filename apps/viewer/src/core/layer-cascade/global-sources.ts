// This makes the map's copy of a place: the same place, with each layer it has no data for pointed at its global file,
// the step on the source (`cascade`) and the exact citation of data/_global/manifest.json as its credit. A place that
// holds its own data (Cluj, Manhattan, Cheile Aiudului) comes back as the SAME object: nothing it draws can change.
//
// What is filled:
//  - a layer place.json declares but the pipeline found empty here (the manifest says so) or knowingly absent;
//  - the canopy treetops (`trees-canopy`) where the mapped trees are such a gap: the global trees ARE the canopy
//    model's treetops, so they are drawn as the canopy (a model, fainter), never as mapped trees;
//  - with `fill: 'all'` also a layer the place does not declare (the global set as the base everywhere); not the
import type { Manifest } from '@orizont3d/data/manifest';
import type { Credit, Lang, Place, SourceCascade } from '../types';
import { GLOBAL_REGISTRY, resolveLayer, TREAPTA_LABEL, treaptaLook, type CascadeOpts, type GlobalEntry } from './resolve';

export const DRAWN_GLOBAL = ['trees-canopy', 'landcover', 'growth'] as const;

/** The base of the global files from the build, else `data/` (the local files next to the app). Always
 *  ends in "/". */
export function globalBase(env: Record<string, unknown> = import.meta.env): string {
  const b = env.VITE_GLOBAL_BASE;
  if (typeof b !== 'string' || !b.trim()) return 'data/';
  const t = b.trim();
  return t.endsWith('/') ? t : `${t}/`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function accessedLong(iso: string | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : null;
}

/** The citation the map SHOWS for a global set in one place: the manifest's exact citation with "(c)" as the (c) sign and,
 *  when the registry knows the day the place's cut was built, "Accessed <day> from" before the page's address (the CHM
 *  registry asks for "Accessed DAY MONTH YEAR"). The manifest and the registry keep the plain citation (a test holds them equal). */
export function shownCitation(g: Pick<GlobalEntry, 'citation' | 'accessed'>, placeId: string): string {
  const base = (g.citation ?? '').replace(/\(c\) /g, '\u00A9 ');
  const day = accessedLong(g.accessed?.[placeId]);
  return day ? base.replace(/ (https?:\/\/\S+)$/, ` Accessed ${day} from $1`) : base;
}

/** The credit key of a global set on the map's copy of a place (apart from a local credit of the same name: Cluj's
 *  own growth credit is `ghsl`, cut by the place's pipeline, not this file). */
export const globalCreditKey = (g: Pick<GlobalEntry, 'credit'>) => `global:${g.credit}`;

export interface GlobalFillOpts extends CascadeOpts { fill?: 'declared' | 'all' }

type Source = Place['sources'][string];

/** The global source for one layer of the place, or null (it has its own data, or no global file is cut for it). */
export function globalSourceFor(place: Place, layer: string, manifest: Manifest | null | undefined, opts: GlobalFillOpts = {}): { source: Source; credit: [string, Credit] } | null {
  if (!manifest) return null;
  const own = place.sources[layer];
  if (!own) {
    const companion = layer === 'trees-canopy' && !!place.sources.trees && resolveLayer(place, 'trees', manifest, opts).source === 'global';
    if (!companion && opts.fill !== 'all') return null;
  }
  const r = resolveLayer(place, layer, manifest, opts);
  if (r.source !== 'global' || r.via !== 'source') return null;
  const g = (opts.registry ?? GLOBAL_REGISTRY).layers[layer]?.global;
  if (!g || !g.citation) return null;
  const citation = shownCitation(g, place.id);
  const cascade: SourceCascade = { treapta: r.treapta, name: r.name, license: r.license, tier: r.tier, citation, layer };
  // Only what the map needs of the place's own entry stays (its title); its url, kind and credit are the global file's.
  const source: Source = { ...(own?.title ? { title: own.title } : {}), kind: g.kind ?? 'pmtiles', url: r.url, credit: globalCreditKey(g), cascade };
  const credit: Credit = { text: citation, license: g.license, tier: g.tier, name: g.name, ...(g.sourceUrl ? { url: g.sourceUrl } : {}) };
  return { source, credit: [globalCreditKey(g), credit] };
}

/** The map's copy of a place: each drawn global layer filled; the place itself when nothing is (same object). */
export function withGlobalLayers(place: Place, manifest: Manifest | null | undefined, opts: GlobalFillOpts = {}): Place {
  const fills = DRAWN_GLOBAL.map((l) => [l, globalSourceFor(place, l, manifest, opts)] as const).filter((x): x is [typeof x[0], NonNullable<typeof x[1]>] => !!x[1]);
  if (!fills.length) return place;
  return {
    ...place,
    sources: { ...place.sources, ...Object.fromEntries(fills.map(([l, f]) => [l, f.source])) },
    credits: { ...place.credits, ...Object.fromEntries(fills.map(([, f]) => f.credit)) },
  };
}

/** A short key of what is filled, for the map to redraw once the manifest has come ('' for a place with its data). */
export const cascadeKey = (place: Place) => DRAWN_GLOBAL.filter((l) => place.sources[l]?.cascade).map((l) => `${l}=${place.sources[l].url}`).join('|');

/** The look of a module layer drawn from a global source (treaptaLook: opacity k, a dash for a line), else null. */
export function sourceLook(place: Place, layer: { source?: unknown }): { k: number; dash: [number, number] | null } | null {
  const c = typeof layer.source === 'string' ? place.sources[layer.source]?.cascade : undefined;
  return c ? treaptaLook(c.treapta) : null;
}

/** The lines a legend, a sheet or a list says for a module drawn (in part) from global sets: the step, the source with
 *  licence and level, and the exact credit. "Global, modeled: Meta / WRI canopy height 1 m (CC BY 4.0, tier A)". */
export function cascadeNotes(layers: string[], place: Place, lang: Lang): { step: string; line: string; credit: string; license: string; modeled: boolean }[] {
  const seen = new Set<string>();
  const out: { step: string; line: string; credit: string; license: string; modeled: boolean }[] = [];
  for (const l of layers) {
    const c = place.sources[l]?.cascade;
    if (!c || seen.has(c.citation)) continue;
    seen.add(c.citation);
    const step = TREAPTA_LABEL[c.treapta][lang];
    const lvl = lang === 'ro' ? `nivel ${c.tier}` : `tier ${c.tier}`;
    const what = c.treapta === 'modeled'
      ? (lang === 'ro' ? 'modelat, nu cartat: aici nu sunt date locale' : 'modeled, not mapped: no local data here')
      : (lang === 'ro' ? 'set global, nu cartat local: aici nu sunt date locale' : 'a global set, not mapped locally: no local data here');
    out.push({ step, line: `${step}: ${c.name} (${c.license}, ${lvl}); ${what}`, credit: c.citation, license: c.license, modeled: c.treapta === 'modeled' });
  }
  return out;
}

/** The cartouche's source rows for the global sets drawn (the citation, with the step said). */
export function cascadeSourceRows(layers: string[], place: Place, lang: Lang): { source: string; license: string }[] {
  return cascadeNotes(layers, place, lang).map((n) => ({ source: `${n.credit} (${n.step})`, license: n.license }));
}

export const planetCreditKey = (r: { credit: string }) => `planet:${r.credit}`;
// planetSources moved to./planet-sources.ts: the first screen imports this module, and the planet cascade's
// code stays in the lazy chunk of the instant-point path.
