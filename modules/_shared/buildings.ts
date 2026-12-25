// Shared by the buildings modules: one row per building, and the numbers behind the story.
import type { Feature, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';
import { GLOBFP_FLAG } from '../../apps/viewer/src/core/globfp-flag.ts';

export function buildingRows(features: Feature[]): Row[] {
  const byId = new Map<string, Row>();
  // A building cut by tile edges comes back in pieces; keep one row per id.
  for (const f of features) {
    const p = f.properties as Record<string, string | number | null>;
    const id = String(p.id);
    if (!byId.has(id)) byId.set(id, { id, name: p.name ?? null, addr: p.addr ?? null, kind: p.kind ?? null, levels: p.levels ?? null, h: p.h ?? null, h_src: p.h_src ?? null, year: p.year ?? null });
  }
  return [...byId.values()];
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const pct = (n: number, total: number) => (total ? Math.round((100 * n) / total) : 0);

export function buildingStats(rows: Row[]): Stat[] {
  const heights = rows.map((r) => r.h).filter((h): h is number => typeof h === 'number');
  const years = rows.map((r) => r.year).filter((y): y is number => typeof y === 'number');
  const med = median(heights);
  return [
    { label: { ro: 'Cladiri in zona vizibila', en: 'Buildings in view' }, value: rows.length },
    { label: { ro: 'Inaltimea mediana', en: 'Median height' }, value: med === null ? null : Math.round(med), unit: 'm' },
    { label: { ro: 'Cea mai inalta', en: 'Tallest' }, value: heights.length ? Math.round(Math.max(...heights)) : null, unit: 'm' },
    { label: { ro: 'Cu inaltime cunoscuta', en: 'With a known height' }, value: pct(heights.length, rows.length), unit: '%' },
    { label: { ro: 'Cu anul constructiei', en: 'With a construction year' }, value: pct(years.length, rows.length), unit: '%' },
    { label: { ro: 'Cea mai veche (an)', en: 'Oldest (year)' }, value: years.length ? Math.min(...years) : null },
    // How honest the heights are (N2; the one method): measured, from the floors, from the Urban Atlas block height,
    // from 3D-GloBFP (a model's estimate per footprint, its own row), unknown (a failed QA counts as unknown).
    { label: { ro: 'Inaltime masurata', en: 'Height measured' }, value: rows.length ? pct(rows.filter((r) => r.h_src === 'm').length, rows.length) : null, unit: '%' },
    { label: { ro: 'Inaltime estimata din etaje', en: 'Height estimated from floors' }, value: rows.length ? pct(rows.filter((r) => r.h_src === 'l').length, rows.length) : null, unit: '%' },
    { label: { ro: 'Inaltime din harta Urban Atlas (media blocului)', en: 'Height from Urban Atlas (block value)' }, value: rows.length ? pct(rows.filter((r) => r.h_src === 'ua' || (!GLOBFP_FLAG.enabled && r.h_src === 'globfp')).length, rows.length) : null, unit: '%' },
    ...(GLOBFP_FLAG.enabled ? [{ label: { ro: 'Inaltime din 3D-GloBFP (estimata pe cladire)', en: 'Height from 3D-GloBFP (modeled per building)' }, value: rows.length ? pct(rows.filter((r) => r.h_src === 'globfp').length, rows.length) : null, unit: '%' }] : []),
    { label: { ro: 'Inaltime necunoscuta', en: 'Height unknown' }, value: rows.length ? pct(rows.filter((r) => !['m', 'l', 'ua', 'globfp'].includes(r.h_src as string)).length, rows.length) : null, unit: '%' },
  ];
}

/** Keys for the place's buildings credit: whatever source place.json names for `buildings`, plus the Urban Atlas Building
 *  Block Height and the 3D-GloBFP credits where the place has them (the one height method puts them in the heights). */
export const buildingsCredit = (place: { sources: Record<string, { credit?: string }>; credits?: Record<string, unknown> }) =>
  [place.sources.buildings?.credit ?? 'osm', ...(['urban-atlas-bbh', ...(GLOBFP_FLAG.enabled ? ['3d-globfp'] as const : [])] as const).filter((k) => place.credits?.[k])];

// Visible on both themes: unknown is a fact worth seeing, not something to hide.
export const NO_DATA = { light: '#c9ccd1', dark: '#4a5162' };

// Building types as the sources name them (Overture class, OSM building=*), in words a reader understands.
const KINDS: Record<string, Record<Lang, string>> = {
  apartments: { ro: 'Bloc', en: 'Apartment block' },
  residential: { ro: 'Locuinte', en: 'Residential building' },
  house: { ro: 'Casa', en: 'House' },
  detached: { ro: 'Casa', en: 'House' },
  commercial: { ro: 'Cladire comerciala', en: 'Commercial building' },
  retail: { ro: 'Magazin', en: 'Shop' },
  office: { ro: 'Birouri', en: 'Office building' },
  industrial: { ro: 'Cladire industriala', en: 'Industrial building' },
  warehouse: { ro: 'Depozit', en: 'Warehouse' },
  construction: { ro: 'Santier', en: 'Under construction' },
  school: { ro: 'Scoala', en: 'School' },
  university: { ro: 'Universitate', en: 'University building' },
  hospital: { ro: 'Spital', en: 'Hospital' },
  church: { ro: 'Biserica', en: 'Church' },
  hotel: { ro: 'Hotel', en: 'Hotel' },
  garage: { ro: 'Garaj', en: 'Garage' },
  garages: { ro: 'Garaje', en: 'Garages' },
};

/** A readable name for the list: the real name, else the address, else the type and floors; never an internal id. */
export function buildingLabel(row: Row, lang: Lang): string {
  if (row.name) return String(row.name);
  const kind = row.kind ? KINDS[String(row.kind)]?.[lang] : null;
  if (row.addr) return kind ? `${kind}, ${row.addr}` : String(row.addr);
  const base = kind ?? (lang === 'ro' ? 'Cladire' : 'Building');
  const floors = row.levels ? (lang === 'ro' ? `, ${row.levels} etaje` : `, ${row.levels} floors`) : '';
  return `${base} ${lang === 'ro' ? 'fara nume' : 'without a name'}${floors}`;
}

export const withLabels = (rows: Row[], lang: Lang): Row[] => rows.map((r) => ({ ...r, label: buildingLabel(r, lang) }));
