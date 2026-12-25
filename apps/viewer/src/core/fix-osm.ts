// "Fix on OSM": where a chosen map object comes from, and the links that edit it at its source. Pure functions, no DOM.
// The object's OSM id is read from the fields the pipeline writes ("w/123", "n/123", "way/123", osm_type + osm_id,
// @type + @id). An object that is not from OSM (a national register, Overture, a model) says where it is from and gets
// no OSM link: editing OSM would not change it. An object from OSM whose id was not kept gets the editor at its place.
import { isBelow } from './breakpoints';

export type OsmType = 'node' | 'way' | 'relation';

/** Where the chosen object comes from. */
export type Origin =
  | { kind: 'osm'; type: OsmType; id: number }
  /** From OSM, but its OSM id is not kept in our data: the editor opens at the place, not on the object. */
  | { kind: 'osm-place'; via: string }
  /** Not from OSM: a correction belongs to its own source. */
  | { kind: 'other'; source: string; license: string | null; modeled: boolean };

/** What the panel knows about the layer the object is drawn from (AdoptLayer.meta, or the base map). */
export interface LayerInfo { source: string; license: string | null; extractedAt: string | null }

const TYPES: Record<string, OsmType> = { n: 'node', node: 'node', w: 'way', way: 'way', r: 'relation', relation: 'relation' };

function typed(type: unknown, id: unknown): { type: OsmType; id: number } | null {
  const t = TYPES[String(type ?? '').toLowerCase()];
  const n = typeof id === 'number' ? id : /^\d+$/.test(String(id ?? '')) ? Number(id) : NaN;
  return t && Number.isSafeInteger(n) && n > 0 ? { type: t, id: n } : null;
}

/** The OSM element of a feature's properties, or null. */
export function osmRef(p: Record<string, unknown> | null | undefined): { type: OsmType; id: number } | null {
  if (!p) return null;
  const m = /^(node|way|relation|n|w|r)\/?(\d+)$/i.exec(String(p.id ?? ''));
  if (m) return typed(m[1], m[2]);
  if (p.osm_id != null) return typed(p.osm_type, p.osm_id);
  if (p['@id'] != null) return typed(p['@type'], p['@id']);
  if (typeof p.osm === 'string') { const o = /^(node|way|relation|n|w|r)\/(\d+)$/i.exec(p.osm); if (o) return typed(o[1], o[2]); }
  return null;
}

/** Ids of the sources that are not OSM, by their prefix in our data (pipeline/sources). */
const NOT_OSM: { prefix: string; source: string; license: string; modeled: boolean }[] = [
  { prefix: 'nyc/', source: 'NYC Street Tree Census (NYC Open Data)', license: 'NYC Open Data terms', modeled: false },
  { prefix: 'c/', source: 'High Resolution Canopy Height Maps (Meta and WRI, 2024), a model', license: 'CC BY 4.0', modeled: true },
];

/** Where the object comes from: its id first, then the layer's source line. Unknown stays unknown. */
export function originOf(p: Record<string, unknown> | null | undefined, layer: LayerInfo | null): Origin {
  const ref = osmRef(p);
  if (ref) return { kind: 'osm', ...ref };
  const id = String(p?.id ?? '');
  const known = NOT_OSM.find((s) => id.startsWith(s.prefix));
  if (known) return { kind: 'other', source: known.source, license: known.license, modeled: known.modeled };
  if (id.startsWith('ov/')) {
    // Overture keeps OSM's footprints with their origin in `fp`; the OSM id itself is not in our tiles
    if (p?.fp === 'osm') return { kind: 'osm-place', via: 'Overture Maps' };
    return { kind: 'other', source: 'Overture Maps Foundation', license: 'ODbL-1.0', modeled: false };
  }
  if (layer && /openstreetmap|openfreemap/i.test(layer.source)) return { kind: 'osm-place', via: layer.source };
  return { kind: 'other', source: layer?.source || '', license: layer?.license ?? null, modeled: /model/i.test(layer?.source ?? '') };
}

const fix = (v: number) => v.toFixed(6);
const zoom = 19;

export interface EditLinks {
  /** iD on the object (or at the place, for osm-place). */
  editor: string | null;
  /** The object's page on openstreetmap.org (its tags and history). */
  view: string | null;
  /** A new OSM note at the place: works on a phone, no account needed. */
  note: string | null;
}

/** The links for an origin at a point [lng, lat]. An object not from OSM gets none. */
export function editLinks(origin: Origin, at: [number, number]): EditLinks {
  const hash = `#map=${zoom}/${fix(at[1])}/${fix(at[0])}`;
  const note = `https://www.openstreetmap.org/note/new${hash}`;
  if (origin.kind === 'osm') {
    return { editor: `https://www.openstreetmap.org/edit?editor=id&${origin.type}=${origin.id}${hash}`, view: `https://www.openstreetmap.org/${origin.type}/${origin.id}`, note };
  }
  if (origin.kind === 'osm-place') return { editor: `https://www.openstreetmap.org/edit?editor=id${hash}`, view: null, note };
  return { editor: null, view: null, note: null };
}

/** Apps for phones that edit OSM (links to their own pages; none of them is opened on an object by a link). */
export const PHONE_APPS = [
  { name: 'StreetComplete', url: 'https://streetcomplete.app/', os: 'Android' },
  { name: 'Every Door', url: 'https://every-door.app/', os: 'Android, iOS' },
  { name: 'MapComplete', url: 'https://mapcomplete.org/', os: 'web' },
] as const;

/** The extract date (YYYY-MM-DD) of an ISO time, or null. */
export function extractDay(iso: string | null | undefined): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso ?? '');
  return m ? m[1] : null;
}

/** A phone or a tablet: a coarse pointer and a narrow screen. */
export function isPhone(w: Pick<Window, 'matchMedia' | 'innerWidth'> | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  if (!w?.matchMedia) return false;
  return w.matchMedia('(pointer: coarse)').matches && isBelow(w.innerWidth, 'expanded');
}

/** The object's label: its name, else its kind or class, else null (the panel says "unnamed"). */
export function labelOf(p: Record<string, unknown> | null | undefined): string | null {
  for (const k of ['name', 'kind', 'class', 'type']) { const v = p?.[k]; if (typeof v === 'string' && v.trim()) return v.trim(); }
  return null;
}

/** A rendered feature as MapLibre returns it (only what the pick reads). */
export interface Rendered { properties: Record<string, unknown> | null; layer: { id: string }; source?: string }
/** A data layer of the app (AdoptLayer, only what the pick reads). */
export interface DataLayer { id: string; name: string; mapLayerId?: string; meta: { source: string; license: string; extractedAt?: string } }

export const BASE_MAP: LayerInfo = { source: 'OpenFreeMap (OpenStreetMap)', license: 'ODbL-1.0', extractedAt: null };

/** The object to correct among the features under the pointer: the first of a data layer (`od:...`), else the first
 *  of the base map that has properties. With its layer's source line. Null when there is nothing. */
export function pick(features: readonly Rendered[], layers: readonly DataLayer[]): { props: Record<string, unknown>; layer: LayerInfo; layerName: string | null } | null {
  const ofLayer = (f: Rendered) => layers.find((l) => l.mapLayerId === f.layer.id || f.layer.id === `od:${l.id}` || f.layer.id.startsWith(`od:${l.id}:`) || f.layer.id.startsWith(`od:${l.id}-`));
  const data = features.find((f) => f.layer.id.startsWith('od:') && f.properties);
  if (data) {
    const l = ofLayer(data);
    return { props: data.properties!, layer: l ? { source: l.meta.source, license: l.meta.license || null, extractedAt: l.meta.extractedAt ?? null } : { source: '', license: null, extractedAt: null }, layerName: l?.name ?? null };
  }
  const base = features.find((f) => f.properties && Object.keys(f.properties).length && !f.layer.id.startsWith('adopt:'));
  return base ? { props: base.properties!, layer: BASE_MAP, layerName: null } : null;
}

/** The public card's links: what the object is, and its links in the order the screen wants them. A computer: iD
 *  first, then the note. A phone (core/fix-osm-flag.ts FIX_OSM_UI): the note first, or only the note. An object not
 *  from OSM: no link, its source named. */
export interface CardFix { origin: Origin; links: { kind: 'editor' | 'note'; href: string }[] }

export function cardFix(p: Record<string, unknown> | null | undefined, at: [number, number], phone: 'note-first' | 'note-only' | 'same' | false, layer: LayerInfo | null = null): CardFix {
  const origin = originOf(p, layer);
  const l = editLinks(origin, at);
  const editor = l.editor ? [{ kind: 'editor' as const, href: l.editor }] : [];
  const note = l.note ? [{ kind: 'note' as const, href: l.note }] : [];
  const links = !phone || phone === 'same' ? [...editor, ...note] : phone === 'note-only' ? note : [...note, ...editor];
  return { origin, links };
}
