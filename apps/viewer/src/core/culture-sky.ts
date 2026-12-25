// The places of culture and the festivals as the stars of the story's marks (core/story-fx.ts, map/story-marks.ts).
// Two static files of the pipeline's `culture` step (data/<place>/culture-places.geojson, culture-festivals.geojson)
// are read once and kept here; a step that asks for them (`fx.cultureSky`) gets one feature per star with the second
// it lights at, its size and its color, all pure.
//
// What is data: where each place and festival venue is (OpenStreetMap), its kind, and the four festival sizes their
// organizers published (TIFF 130,000; UNTOLD 500,000; Electric Castle 262,000; Jazz in the Park 20,000; the last
// three as the press quoted them). What is drawn: the order the stars light in (by distance from Piața Unirii), the
// size rule (log), the yellows, the halo. A festival without a published size is a standard star, "size not
// published"; a size is never estimated.
import { dataUrl } from '@orizont3d/data/data';

export interface CultureFx {
  /** places: 'off' | 'light' (light up one by one over `places.seconds`) | 'on' | 'dim' */
  places?: 'off' | 'light' | 'on' | 'dim';
  /** the dust of the sky (public art, monuments): very faint, no color */
  dust?: boolean;
  /** festivals: 'off' | 'light' (each lights at its own second, a ring) | 'on' | 'dim' (all at ~15 %) */
  festivals?: 'off' | 'light' | 'on' | 'dim';
  /** the festivals kept lit while the others are dimmed (the Christmas market on beat 6) */
  keep?: string[];
  /** the festivals whose name is written in this step (with the size where it is published) */
  labels?: string[];
  /** seconds over which the places light (beat 2) and the first festival's second / the gap between two (beat 4) */
  seconds?: number; at?: number; gap?: number;
  /** the order the festivals light in (ids), the biggest last */
  order?: string[];
  lines?: boolean;
  /** Natural Earth's coastlines and borders over Europe (Romania's a little stronger), fading in from `worldOn` s */
  world?: boolean; worldOn?: number;
  /** the wind's back trajectories to Cluj (yellow threads), lit from `trajOn` s */
  traj?: boolean; trajOn?: number;
  /** the sky chart's twinkle (beat 1) */
  sparkles?: boolean;
  /** A few discreet place names on the map (proper names, the same in EN and RO), each from `on` s */
  placeNames?: { label: string; at: [number, number]; on: number }[];
  /** The trajectory's own label, by its far end, from `trajLabelOn` s */
  trajLabel?: { en: string; ro: string }; trajLabelOn?: number;
  /** Cluj as one yellow point, its name from `clujOn` s (null = no name) */
  cluj?: boolean; clujOn?: number | null;
}

interface Pt { lng: number; lat: number }
export interface CulturePlace extends Pt { role: 'core' | 'dust' | 'other'; name: string | null; cls: string }
export interface CultureFestival extends Pt { id: string; name: string; kind: string; size: number | null; start: string; end: string; inCity: boolean }
export interface CultureData { places: CulturePlace[]; festivals: CultureFestival[]; lines: [number, number][][];
  /** Natural Earth over Europe (coastlines, land borders; Romania apart) and the wind's back trajectories to Cluj */
  world: { coords: [number, number][]; ro: boolean }[]; traj: [number, number][][];
  /** the sky chart's brightest stars, for their twinkle over the image (pipeline/sources/sky_chart_25.py) */
  sparks: { at: [number, number]; r: number; color: string; ph: number; sp: number }[] }

let cache: { place: string; data: CultureData } | null = null;
let pending: Promise<CultureData | null> | null = null;
export const cultureNow = (placeId?: string): CultureData | null => (cache && (!placeId || cache.place === placeId) ? cache.data : null);

/** Reads the two files once per place (null when one is missing: nothing is drawn, null over wrong). */
export function loadCulture(placeId: string): Promise<CultureData | null> {
  if (cache?.place === placeId) return Promise.resolve(cache.data);
  if (pending) return pending;
  pending = Promise.all([fetch(dataUrl(`data/${placeId}/culture-places.geojson`)), fetch(dataUrl(`data/${placeId}/culture-festivals.geojson`)), fetch(dataUrl(`data/${placeId}/somes-in-uat-25.geojson`)), fetch(dataUrl(`data/${placeId}/boundary.geojson`)), fetch(dataUrl(`data/${placeId}/natural-earth-europe-25.geojson`)), fetch(dataUrl(`data/${placeId}/wind-back-trajectories-25.geojson`)), fetch(dataUrl(`data/${placeId}/sky-7nov-0600-sparkles.geojson`))])
    .then(async ([a, b, rv, bd, ne, tj, sk]) => {
      if (!a.ok || !b.ok) return null;
      const pa = await a.json() as { features: { geometry: { coordinates: [number, number] }; properties: Record<string, unknown> }[] };
      const pb = await b.json() as typeof pa;
      const data: CultureData = {
        places: pa.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], role: f.properties.role as CulturePlace['role'], name: (f.properties.name as string) ?? null, cls: String(f.properties.class) })),
        festivals: pb.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], id: String(f.properties.festival), name: String(f.properties.name_en), kind: String(f.properties.kind),
          size: typeof f.properties.size === 'number' ? f.properties.size : null, start: String(f.properties.start), end: String(f.properties.end), inCity: !!f.properties.in_city })),
        lines: [], world: [], traj: [], sparks: [],
      };
      const lines: [number, number][][] = [];
      if (rv.ok) for (const f of ((await rv.json()) as { features: { geometry: { type: string; coordinates: [number, number][] }; properties: Record<string, unknown> }[] }).features)
        if (f.geometry.type === 'LineString' && /^Someșu(l)? Mic$/.test(String(f.properties.name))) lines.push(f.geometry.coordinates);
      if (bd.ok) { const g = await bd.json() as { features?: { geometry: { type: string; coordinates: unknown } }[]; geometry?: { type: string; coordinates: unknown } };
        for (const geom of (g.features ?? [g]).map((f) => f.geometry).filter(Boolean)) {
          const polys = (geom!.type === 'MultiPolygon' ? geom!.coordinates : [geom!.coordinates]) as [number, number][][][];
          for (const poly of polys) for (const ring of poly) lines.push(ring);
        } }
      data.lines = lines;
      if (ne.ok) for (const f of ((await ne.json()) as { features: { geometry: { coordinates: [number, number][] }; properties: { ro?: boolean } }[] }).features) data.world.push({ coords: f.geometry.coordinates, ro: !!f.properties.ro });
      if (sk.ok) for (const f of ((await sk.json()) as { features: { geometry: { coordinates: [number, number] }; properties: { r: number; color: string; ph: number; sp: number } }[] }).features) data.sparks.push({ at: f.geometry.coordinates, ...f.properties });
      if (tj.ok) for (const f of ((await tj.json()) as { features: { geometry: { coordinates: [number, number][] } }[] }).features.slice(0, 1)) data.traj.push(f.geometry.coordinates);
      cache = { place: placeId, data };
      return data;
    })
    .catch(() => null)
    .finally(() => { pending = null; });
  return pending;
}

/** Piața Unirii, where the lighting starts (the old center's square). */
export const UNIRII: [number, number] = [23.5898, 46.7698];
/** The size rule of the brief (sect. 4): r = r0 (1 + 0.7 log10(N / 10,000)), capped at 500,000; null = the standard star. */
export const SIZE_CAP = 500000;
export function starScale(n: number | null): number {
  if (n === null || !(n > 0)) return 1;
  return 1 + 0.7 * Math.log10(Math.min(SIZE_CAP, Math.max(10000, n)) / 10000);
}
/** The places, the standard festival, and the sized festivals from 20,000 to 500,000 on the same log scale (#f0d759
 *  at 20,000 .. #fdedd3 at 500,000); the market lit tonight takes the brightest. */
export const YELLOW = { place: '#c3ad33', standard: '#dfa953', low: '#f0d759', high: '#fdedd3' } as const;
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function festivalColor(n: number | null): string {
  if (n === null) return YELLOW.standard;
  const k = Math.max(0, Math.min(1, Math.log10(n / 20000) / Math.log10(SIZE_CAP / 20000)));
  const a = hex(YELLOW.low), b = hex(YELLOW.high);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
/** Metres between two points (equirectangular, enough at a city's scale). */
export const metres = (a: [number, number], b: [number, number]) => { const kx = 111320 * Math.cos((b[1] * Math.PI) / 180); return Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110540); };

/** The size written beside a star: "130,000" / "130 000". */
export const sizeText = (n: number, lang: 'ro' | 'en') => (lang === 'ro' ? n.toLocaleString('en-US').replace(/,/g, ' ') : n.toLocaleString('en-US'));

/** The step's stars as features of the story's marks. `on`: the second into the step the star lights at (0 = lit from
 *  the start); `r`: the core's radius in px at 1080p; `halo`: the halo's radius; `a`: its opacity when lit. */
export function cultureFeatures(fx: CultureFx, data: CultureData, lang: 'ro' | 'en') {
  const out: { type: 'Feature'; properties: Record<string, unknown>; geometry: { type: 'Point'; coordinates: [number, number] } }[] = [];
  const pt = (p: Pt): { type: 'Point'; coordinates: [number, number] } => ({ type: 'Point', coordinates: [p.lng, p.lat] });
  if (fx.sparkles) for (const k of data.sparks) out.push({ type: 'Feature', properties: { kind: 'cspark', r: k.r, color: k.color, ph: k.ph, sp: k.sp }, geometry: { type: 'Point', coordinates: k.at } });
  if (fx.world) for (const w of data.world) out.push({ type: 'Feature', properties: { kind: 'cworld', ro: w.ro, on: fx.worldOn ?? 0 }, geometry: { type: 'LineString', coordinates: w.coords } as never });
  if (fx.traj) for (const t of data.traj) out.push({ type: 'Feature', properties: { kind: 'ctraj', on: fx.trajOn ?? 0 }, geometry: { type: 'LineString', coordinates: t } as never });
  // Drawn by the label layer that already shows "Cluj-Napoca" (a second symbol layer in this source broke its tiles at
  // the city's zoom, the outline with them)
  if (fx.traj && fx.trajLabel && data.traj[0]?.length) out.push({ type: 'Feature', properties: { kind: 'cfestlab', label: fx.trajLabel[lang], on: fx.trajLabelOn ?? 1.5, size: '', r: 0 }, geometry: { type: 'Point', coordinates: data.traj[0][0] } });
  for (const p of fx.placeNames ?? []) out.push({ type: 'Feature', properties: { kind: 'cfestlab', label: p.label, on: p.on, size: '', r: 0 }, geometry: { type: 'Point', coordinates: p.at } });
  if (fx.cluj) {
    out.push({ type: 'Feature', properties: { kind: 'cstar', on: 0, ph: 0, r: 3, halo: 9, color: YELLOW.low, a: 1 }, geometry: { type: 'Point', coordinates: UNIRII } });
    if (fx.clujOn !== null && fx.clujOn !== undefined) out.push({ type: 'Feature', properties: { kind: 'cfestlab', on: fx.clujOn, label: 'Cluj-Napoca', size: '', r: 3 }, geometry: { type: 'Point', coordinates: UNIRII } });
  }
  if (fx.lines) for (const l of data.lines) out.push({ type: 'Feature', properties: { kind: 'cline' }, geometry: { type: 'LineString', coordinates: l } as never });
  if (fx.dust) for (const p of data.places) if (p.role === 'dust') out.push({ type: 'Feature', properties: { kind: 'cdust', on: 0 }, geometry: pt(p) });
  const places = fx.places ?? 'off';
  if (places !== 'off') {
    const core = data.places.filter((p) => p.role === 'core');
    const far = Math.max(1, ...core.map((p) => metres([p.lng, p.lat], UNIRII)));
    const secs = fx.seconds ?? 6;
    for (const p of core) {
      // the order of lighting: from Piața Unirii outward, eased so the center fills first (as the first stars at dusk)
      const d = metres([p.lng, p.lat], UNIRII) / far;
      const on = places === 'light' ? secs * Math.sqrt(d) : 0;
      out.push({ type: 'Feature', properties: { kind: 'cstar', on, ph: ((out.length * 0.618034) % 1) * 2 * Math.PI, r: 1.8, halo: 10, color: YELLOW.place, a: places === 'dim' ? 0.35 : 1 }, geometry: pt(p) });
    }
  }
  const fest = fx.festivals ?? 'off';
  if (fest !== 'off') {
    const order = fx.order ?? [];
    for (const f of data.festivals) {
      const k = starScale(f.size), i = order.indexOf(f.id);
      const on = fest === 'light' ? (fx.at ?? 0.4) + (i < 0 ? 0 : i) * (fx.gap ?? 1.2) : 0;
      const kept = (fx.keep ?? []).includes(f.id);
      const color = f.id === 'targ_craciun' ? YELLOW.high : festivalColor(f.size);
      const a = fest === 'dim' && !kept ? 0.15 : 1;
      out.push({ type: 'Feature', properties: { kind: 'cfest', id: f.id, on, ph: ((out.length * 0.618034) % 1) * 2 * Math.PI, r: 1.6 + 0.9 * k, halo: 16 * k, color, a, ring: fest === 'light' ? 1 : 0 }, geometry: pt(f) });
    }
    // one name per festival (its first venue), written in its own scene only
    const seen = new Set<string>();
    for (const f of data.festivals) {
      if (!(fx.labels ?? []).includes(f.id) || seen.has(f.id)) continue;
      seen.add(f.id);
      const i = order.indexOf(f.id), on = fest === 'light' ? (fx.at ?? 0.4) + (i < 0 ? 0 : i) * (fx.gap ?? 1.2) : 0;
      out.push({ type: 'Feature', properties: { kind: 'cfestlab', on, label: lineup(f, lang), size: '', r: 3.6 * starScale(f.size) }, geometry: pt(f) });
    }
  }
  return out;
}

const MONTHS = { en: ['JAN', 'FEB', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUG', 'SEPT', 'OCT', 'NOV', 'DEC'], ro: ['IANUARIE', 'FEBRUARIE', 'MARTIE', 'APRILIE', 'MAI', 'IUNIE', 'IULIE', 'AUGUST', 'SEPTEMBRIE', 'OCTOMBRIE', 'NOIEMBRIE', 'DECEMBRIE'] };
export function lineup(f: CultureFestival, lang: 'ro' | 'en'): string {
  const name = f.id === 'tiff' ? 'TIFF' : f.id === 'targ_craciun' ? (lang === 'ro' ? 'TÂRGUL DE CRĂCIUN' : 'CHRISTMAS MARKET') : f.name.toUpperCase();
  if (f.id === 'targ_craciun') return lang === 'ro' ? `${name} · ÎN SEARA ASTA · 20:00` : `${name} · TONIGHT · 8 P.M.`;
  const [y0, m0, d0] = f.start.split('-').map(Number), [, m1, d1] = f.end.split('-').map(Number);
  void y0;
  const span = m0 === m1 ? (lang === 'ro' ? `${d0}-${d1} ${MONTHS.ro[m0 - 1]}` : `${MONTHS.en[m0 - 1]} ${d0}-${d1}`) : (lang === 'ro' ? `${d0} ${MONTHS.ro[m0 - 1]} - ${d1} ${MONTHS.ro[m1 - 1]}` : `${MONTHS.en[m0 - 1]} ${d0} - ${MONTHS.en[m1 - 1]} ${d1}`);
  const tail = !f.inCity ? 'BONȚIDA' : f.size !== null ? sizeText(f.size, lang) : '';
  return [name, span, tail].filter(Boolean).join(' · ');
}
