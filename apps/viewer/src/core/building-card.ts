// What we know about one building (points 29 and 83): its fields from the tiles, read honestly. The height says where it
// comes from (measured, from the number of floors, failed the checks, or not known: "no height information", never a
// guess), with its level A-D; the footprint's source; a link to correct it in OpenStreetMap at its place.
import type { Lang } from './types';
import { GLOBFP_FLAG } from './globfp-flag';
import { drawnRoof } from './building-look';

export interface BuildingProps {
  id?: string; name?: string; addr?: string; kind?: string; h?: number | null; h_src?: string | null; levels?: number; year?: number; fp?: string; fp_ha?: number;
  roof?: string | null; roof_h?: number | null; roof_src?: string | null; colour?: string; roof_colour?: string; parts?: number;
  material?: string; roof_material?: string;
}

const ROOF_SRC: Record<string, { ro: string; en: string }> = {
  m: { ro: 'înălțimea măsurată', en: 'measured height' },
  l: { ro: 'înălțimea din etajele acoperișului', en: 'height from the roof levels' },
  est: { ro: 'înălțimea estimată din lățime (panta 30°)', en: 'height estimated from the width (30° pitch)' },
};

/** The roof: its OSM shape and where its height comes from, what is drawn, or "unknown". */
export function roofInfo(p: BuildingProps, lang: Lang): string {
  const ro = lang === 'ro';
  if (!p.roof) return ro ? 'necunoscut (fără roof:shape în OSM)' : 'unknown (no roof:shape in OSM)';
  if (p.roof === 'flat') return ro ? 'plat (OSM)' : 'flat (OSM)';
  if (!drawnRoof(p.roof)) return ro ? `${p.roof} (OSM), desenat plat` : `${p.roof} (OSM), drawn flat`;
  const as = p.roof === 'onion' ? (ro ? ', desenat ca dom' : ', drawn as a dome') : '';
  if (typeof p.roof_h !== 'number') return ro ? `${p.roof} (OSM), nedesenat: înălțimea clădirii lipsește` : `${p.roof} (OSM), not drawn: the building has no height`;
  const src = (p.roof_src && ROOF_SRC[p.roof_src]?.[lang]) || (ro ? 'sursa nespecificată' : 'source not given');
  return `${p.roof} (OSM)${as}, ${Math.round(p.roof_h * 10) / 10} m, ${src}`;
}

const SRC: Record<string, { ro: string; en: string; tier: 'A' | 'B' | 'C' | 'D' }> = {
  m: { ro: 'măsurată', en: 'measured', tier: 'A' },
  l: { ro: 'estimată din numărul de etaje (3,2 m pe etaj)', en: 'estimated from the number of floors (3.2 m a floor)', tier: 'C' },
  ...(GLOBFP_FLAG.enabled ? {
    ua: { ro: 'Urban Atlas BBH 2021, valoarea blocului', en: 'Urban Atlas BBH 2021, block value', tier: 'A' as const },
    globfp: { ro: '3D-GloBFP, estimată pe clădire (model)', en: '3D-GloBFP, modeled per building', tier: 'A' as const },
  } : {}),
  suspect: { ro: 'suspectă (a picat verificările)', en: 'suspect (failed the checks)', tier: 'D' },
};

export function heightInfo(p: BuildingProps, lang: Lang): { value: string; source: string; tier: 'A' | 'B' | 'C' | 'D' | null } {
  if (typeof p.h !== 'number') return { value: lang === 'ro' ? 'nu există informație de înălțime' : 'no height information', source: lang === 'ro' ? 'necunoscută' : 'unknown', tier: null };
  const s = (p.h_src && SRC[p.h_src]) || { ro: 'sursa nespecificată', en: 'source not given', tier: 'C' as const };
  return { value: `${Math.round(p.h * 10) / 10} m`, source: s[lang], tier: s.tier };
}

/** The footprint's origin from the id and the `fp` field. */
export function footprintSource(p: BuildingProps, lang: Lang): string {
  const id = String(p.id ?? '');
  if (id.startsWith('bin/')) return lang === 'ro' ? `BIN ${id.slice(4)}` : `BIN ${id.slice(4)}`;
  if (p.fp === 'osm') return 'OpenStreetMap (ODbL)';
  if (id.startsWith('ov/')) return 'Overture Maps';
  return id ? id : '-';
}

/** OpenStreetMap's editor at the building's place. */
export const osmEditUrl = (lng: number, lat: number) => `https://www.openstreetmap.org/edit#map=20/${lat.toFixed(6)}/${lng.toFixed(6)}`;

/** The card's rows, in reading order; absent fields are left out, the height always there. */
export function cardRows(p: BuildingProps, lang: Lang): [string, string][] {
  const ro = lang === 'ro';
  const h = heightInfo(p, lang);
  const rows: [string, string][] = [];
  if (p.addr) rows.push([ro ? 'adresa' : 'address', p.addr]);
  if (p.kind) rows.push([ro ? 'tip' : 'kind', p.kind]);
  rows.push([ro ? 'înălțime' : 'height', h.value]);
  // The height in people, the scale everyone carries (1.75 m a person), only for a known height.
  if (typeof p.h === 'number' && p.h > 0) rows.push([ro ? 'pe scara omului' : 'on a human scale', peopleTall(p.h, lang)]);
  rows.push([ro ? 'sursa înălțimii' : 'height source', h.tier ? `${h.source} (${ro ? 'nivel' : 'level'} ${h.tier})` : h.source]);
  if (typeof p.levels === 'number') rows.push([ro ? 'etaje' : 'floors', String(p.levels)]);
  if (typeof p.year === 'number') rows.push([ro ? 'anul construirii' : 'year built', String(p.year)]);
  rows.push([ro ? 'acoperiș' : 'roof', roofInfo(p, lang)]);
  if (p.colour || p.roof_colour) {
    rows.push([ro ? 'culori (OSM)' : 'colours (OSM)', [p.colour && `${ro ? 'fațadă' : 'facade'} ${p.colour}`, p.roof_colour && `${ro ? 'acoperiș' : 'roof'} ${p.roof_colour}`].filter(Boolean).join(', ')]);
  }
  if (p.material || p.roof_material) {
    rows.push([ro ? 'materiale (OSM)' : 'materials (OSM)', [p.material && `${ro ? 'fațadă' : 'facade'} ${p.material}`, p.roof_material && `${ro ? 'acoperiș' : 'roof'} ${p.roof_material}`].filter(Boolean).join(', ')]);
  }
  if (p.parts === 1) rows.push([ro ? 'părți' : 'parts', ro ? 'desenată din părțile ei (OSM building:part)' : 'drawn from its parts (OSM building:part)']);
  if (typeof p.fp_ha === 'number') rows.push([ro ? 'amprenta la sol' : 'footprint', `${Math.round(p.fp_ha * 10000)} m²`]);
  rows.push([ro ? 'sursa conturului' : 'footprint source', footprintSource(p, lang)]);
  return rows;
}

/** "a 45 m building = 26 people standing on each other's shoulders" (1.75 m a person). */
export function peopleTall(h: number, lang: Lang): string {
  const n = Math.max(1, Math.round(h / 1.75));
  return lang === 'ro' ? `${n} ${n === 1 ? 'om' : 'oameni'} unul peste altul (1,75 m de om)` : `${n} ${n === 1 ? 'person' : 'people'} standing on each other (1.75 m each)`;
}

/** The buildings in view, as the card shows them, and the one chosen (the public card and the app's pick share it). */
export type ChosenBuilding = { list: { props: BuildingProps; at: [number, number] }[]; i: number } | null;
