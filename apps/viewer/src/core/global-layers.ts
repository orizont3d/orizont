// The layers of the global view (GLOBAL-VIEW F3, spec 4.4 / 4.5): which layers the panel offers in a profile, what each
// says about itself (source, tier, kind, read time), what it knows of the past, the one shared time slider, the rows of the
// alternative table, and the recorded snapshot an export plays (never a live call). Pure: the clock is always given.
import { LIVE_SOURCES, liveSourcesFor, type LiveKind, type LiveSource } from './live-source';
import { PUBLIC } from './public-build';
import { liveCurrentAt, liveFailed, liveLabel, type LiveId, type LiveState } from './live-status';
import type { Profile, Tier } from './profile';
import type { Quake } from './quakes';
import type { SatFixture, SatPos } from './live-satellites';
import type { WindPoint } from './wind';
import { pick, pm25Band, type Aircraft, type AirCell, type Fire, type Ship } from './live-feeds';

export type Lang = 'ro' | 'en';
export type GlobeLayerId = 'quakes' | 'satellites' | 'wind' | 'daily-imagery' | 'night-lights' | 'aircraft' | 'fires' | 'air' | 'ships';

/** What a layer knows of the past: 'follows' the slider (its own data for that moment), 'static' (an undated composite),
 *  'none' (no past: the layer goes off with a message, it never shows "now" in place of the past). */
export type PastMode = 'follows' | 'static' | 'none';

export interface GlobeLayerDef { id: GlobeLayerId; label: Record<Lang, string>; what: Record<Lang, string>; source: LiveId; past: PastMode; defaultOn: boolean }

export const GLOBE_LAYERS: GlobeLayerDef[] = [
  { id: 'daily-imagery', source: 'daily-imagery', past: 'follows', defaultOn: false,
    label: { en: 'Daily imagery', ro: 'Imagini zilnice' }, what: { en: 'The last complete day, true color', ro: 'Ultima zi completă, culori reale' } },
  { id: 'night-lights', source: 'night-lights', past: 'static', defaultOn: true,
    label: { en: 'Night lights', ro: 'Lumini de noapte' }, what: { en: 'An undated composite, the same at any time', ro: 'Un compozit fără dată, la fel la orice moment' } },
  { id: 'quakes', source: 'quakes', past: 'follows', defaultOn: true,
    label: { en: 'Earthquakes', ro: 'Cutremure' }, what: { en: 'Magnitude 2.5+ of the past day, 4.5+ for a past moment', ro: 'Magnitudine 2,5+ în ultima zi, 4,5+ pentru un moment din trecut' } },
  { id: 'satellites', source: 'satellites', past: 'follows', defaultOn: false,
    label: { en: 'Satellites', ro: 'Sateliți' }, what: { en: 'ISS, Earth observation and navigation satellites, positions propagated from orbital elements', ro: 'ISS, sateliți de observare și de navigație, poziții calculate din elemente orbitale' } },
  { id: 'wind', source: 'wind', past: 'none', defaultOn: false,
    label: { en: 'Wind', ro: 'Vânt' }, what: { en: '10 m wind on a sparse world grid (a weather model)', ro: 'Vânt la 10 m pe o grilă rară (un model meteo)' } },
  // F4: current positions through the proxy; none knows the past (a past moment turns them off with a message).
  { id: 'aircraft', source: 'aircraft', past: 'none', defaultOn: false,
    label: { en: 'Aircraft', ro: 'Avioane' }, what: { en: 'Current positions in six sampled regions, no identity, no trails, military and privacy-flagged aircraft left out', ro: 'Poziții curente în șase regiuni eșantionate, fără identitate, fără urme, avioanele militare și cele cu confidențialitate sunt omise' } },
  { id: 'fires', source: 'fires', past: 'none', defaultOn: false,
    label: { en: 'Active fires', ro: 'Incendii active' }, what: { en: 'Satellite hotspots of the past 24 h: a detected hotspot, not a confirmed fire', ro: 'Puncte termice din satelit în ultimele 24 h: un punct detectat, nu un incendiu confirmat' } },
  { id: 'air', source: 'air', past: 'none', defaultOn: false,
    label: { en: 'Air quality (PM2.5)', ro: 'Calitatea aerului (PM2.5)' }, what: { en: 'Citizen sensors, not official: the median of three or more outdoor sensors per 1 degree cell', ro: 'Senzori cetățeni, nu oficiali: mediana a trei sau mai mulți senzori de exterior pe celulă de 1 grad' } },
  { id: 'ships', source: 'ships', past: 'none', defaultOn: false,
    label: { en: 'Ships (Finland only)', ro: 'Nave (doar Finlanda)' }, what: { en: 'AIS positions in Finnish waters only, no names, no trails; there is nothing elsewhere', ro: 'Poziții AIS doar în apele Finlandei, fără nume, fără urme; în alte locuri nu există nimic' } },
];

export const KIND_LABEL: Record<LiveKind, Record<Lang, string>> = {
  measured: { en: 'Measured', ro: 'Măsurat' }, estimated: { en: 'Estimated', ro: 'Estimat' }, scenario: { en: 'Scenario', ro: 'Scenariu' },
};
export const TIER_LABEL: Record<Tier, Record<Lang, string>> = {
  A: { en: 'Tier A, open', ro: 'Nivel A, deschis' }, B: { en: 'Tier B, non-commercial', ro: 'Nivel B, necomercial' },
  C: { en: 'Tier C, API', ro: 'Nivel C, API' }, D: { en: 'Tier D, not confirmed', ro: 'Nivel D, neconfirmat' },
};

/** The layers a profile may show, from the sources it gets (live-source.ts liveSourcesFor): the commercial one never
 *  gets a source of tier B or D, and the public build none held from it; such a layer is not offered at all. */
export function layersFor(profile: Profile, sources: LiveSource[] = LIVE_SOURCES, publicBuild: boolean = PUBLIC): GlobeLayerDef[] {
  const offered = new Set(liveSourcesFor(profile, sources, publicBuild).map((s) => s.id));
  return GLOBE_LAYERS.filter((l) => offered.has(l.source));
}

/** Every layer's own credit line, for the map's attribution control (only the layers drawn). */
export const attributionLines = (on: ReadonlySet<GlobeLayerId>, profile: Profile, sources: LiveSource[] = LIVE_SOURCES): string[] =>
  layersFor(profile, sources).filter((l) => on.has(l.id)).map((l) => sources.find((s) => s.id === l.source)!.credit.attribution);

export const initialLayers = (profile: Profile): Set<GlobeLayerId> => new Set(layersFor(profile).filter((l) => l.defaultOn).map((l) => l.id));
export const toggled = (on: ReadonlySet<GlobeLayerId>, id: GlobeLayerId): Set<GlobeLayerId> => { const n = new Set(on); if (n.has(id)) n.delete(id); else n.add(id); return n; };

// ---- the shared time slider: 0 = live, 1..SLIDER_MAX_DAYS = that many whole days back, one value for every layer ----
export const SLIDER_MAX_DAYS = 30;
/** Where the range's thumb stands for a number of days back: its scale reads "30 days back" on the left and "Live" on
 *  the right, so live is the right end. The arrow keys follow the scale: right is toward live. */
export const sliderPosition = (daysBack: number): number => SLIDER_MAX_DAYS - Math.max(0, Math.min(SLIDER_MAX_DAYS, Math.round(daysBack)));
/** The days back of a thumb's position (the inverse of sliderPosition). */
export const daysFromPosition = (position: number): number => sliderPosition(position);
const hourStart = (d: Date) => new Date(Math.floor(d.getTime() / 3600000) * 3600000);

/** The moment (the app's `when`, 'YYYY-MM-DDTHH:mm' UTC) of a slider value; undefined = live. */
export function whenFromSlider(v: number, now: Date): string | undefined {
  const d = Math.max(0, Math.min(SLIDER_MAX_DAYS, Math.round(v)));
  return d === 0 ? undefined : new Date(hourStart(now).getTime() - d * 86400000).toISOString().slice(0, 16);
}
export function sliderFromWhen(when: string | undefined, now: Date): number {
  if (!when || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) return 0;
  const t = new Date(`${when}:00Z`).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.min(SLIDER_MAX_DAYS, Math.round((now.getTime() - t) / 86400000))) : 0;
}
export function sliderText(v: number, now: Date, lang: Lang): string {
  const w = whenFromSlider(v, now);
  if (!w) return lang === 'ro' ? 'Acum, în timp real' : 'Now, live';
  const d = Math.round(v);
  return lang === 'ro' ? `Acum ${d} ${d === 1 ? 'zi' : 'zile'}, ${w.replace('T', ' ')} UTC` : `${d} ${d === 1 ? 'day' : 'days'} ago, ${w.replace('T', ' ')} UTC`;
}

/** The keys the panel itself handles: Escape inside an open panel collapses it (the focus goes back to its button). */
export const panelKey = (key: string, open: boolean): 'close' | null => (key === 'Escape' && open ? 'close' : null);

// ---- one row of the layers list ----
export type LayerStatus = 'off' | 'on' | 'no-data' | 'no-past' | 'no-proxy' | 'failed';
export interface LayerRow { id: GlobeLayerId; label: string; what: string; source: string; licence: string; tier: Tier; tierText: string; kind: LiveKind; kindText: string; read: string; status: LayerStatus; statusText: string; on: boolean }

const STATUS: Record<LayerStatus, Record<Lang, string>> = {
  off: { en: 'Off', ro: 'Oprit' }, on: { en: 'On', ro: 'Pornit' },
  'no-data': { en: 'No data', ro: 'Fără date' }, 'no-past': { en: 'Does not know the past, off for this moment', ro: 'Nu cunoaște trecutul, oprit pentru acest moment' },
  // A build without VITE_LIVE_PROXY_URL says why the proxied layers are empty, not only "No data".
  'no-proxy': { en: 'Live data needs a proxy', ro: 'Datele live au nevoie de un proxy' },
  // A layer switched on whose last read failed says so, never "On"
  failed: { en: 'Read failed, nothing shown', ro: 'Citirea a eșuat, nu se arată nimic' },
};

export function layerRows(profile: Profile, on: ReadonlySet<GlobeLayerId>, past: boolean, states: Partial<Record<LiveId, LiveState>>, now: Date, lang: Lang, sources: LiveSource[] = LIVE_SOURCES, noProxy = false): LayerRow[] {
  return layersFor(profile, sources).map((l) => {
    const s = sources.find((x) => x.id === l.source)!;
    const st = states[l.source] ?? {};
    const isOn = on.has(l.id);
    let status: LayerStatus = 'off';
    if (isOn) {
      if (past && l.past === 'none') status = 'no-past';
      else if (noProxy && s.access === 'proxy') status = 'no-proxy';
      else if (liveFailed(st)) status = 'failed';
      else if (l.past === 'static') status = 'on';
      else if (s.delivery === 'tiles') status = liveFailed(st) ? 'no-data' : 'on';
      else status = liveCurrentAt(st) ? 'on' : 'no-data';
    }
    return { id: l.id, label: l.label[lang], what: l.what[lang], source: s.credit.text, licence: s.credit.licence, tier: s.tier, tierText: TIER_LABEL[s.tier][lang], kind: s.kind, kindText: KIND_LABEL[s.kind][lang],
      read: l.past === 'static' ? (lang === 'ro' ? 'compozit fără dată' : 'undated composite') : liveLabel(st, now, lang), status, statusText: STATUS[status][lang], on: isOn };
  });
}

// ---- the alternative table: each live layer, what, where, value, time, source ----
export interface TableRow { layer: GlobeLayerId; what: string; where: string; value: string; time: string; source: string }
export interface GlobeData { quakes: Quake[]; sats: SatPos[]; wind: WindPoint[]; aircraft: Aircraft[]; fires: Fire[]; air: AirCell[]; ships: Ship[]; readAt: Partial<Record<LiveId, Date | null>>; clock: Date; imageryDay: string }

export const TABLE_PER_LAYER = 10;
const utc = (d: Date) => `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const ll = (lat: number, lng: number) => `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(1)}° ${lng >= 0 ? 'E' : 'W'}`;
const NO_DATA: Record<Lang, string> = { en: 'No data', ro: 'Fără date' };

export function tableRows(profile: Profile, on: ReadonlySet<GlobeLayerId>, d: GlobeData, lang: Lang, sources: LiveSource[] = LIVE_SOURCES): TableRow[] {
  const out: TableRow[] = [];
  const src = (id: LiveId) => sources.find((s) => s.id === id)!.credit.text;
  for (const l of layersFor(profile, sources)) {
    if (!on.has(l.id)) continue;
    const label = l.label[lang];
    const none = (): TableRow => ({ layer: l.id, what: label, where: '-', value: NO_DATA[lang], time: '-', source: src(l.source) });
    const at = (id: LiveId) => { const t = d.readAt[id]; return t ? utc(t) : '-'; };
    if (l.id === 'quakes') {
      const q = d.quakes.slice(0, TABLE_PER_LAYER);
      if (!q.length) out.push(none());
      for (const x of q) out.push({ layer: l.id, what: `${lang === 'ro' ? 'Cutremur' : 'Earthquake'} M${x.mag.toFixed(1)}`, where: `${x.place || ll(x.lat, x.lng)} (${ll(x.lat, x.lng)})`,
        value: `${lang === 'ro' ? 'adâncime' : 'depth'} ${Math.round(x.depth)} km`, time: utc(new Date(x.time)), source: src('quakes') });
    } else if (l.id === 'satellites') {
      if (!d.sats.length) out.push(none());
      for (const s of d.sats.slice(0, TABLE_PER_LAYER)) out.push({ layer: l.id, what: s.name, where: ll(s.lat, s.lng),
        value: `${lang === 'ro' ? 'altitudine' : 'altitude'} ${Math.round(s.altKm)} km (${KIND_LABEL.estimated[lang].toLowerCase()})`, time: utc(d.clock), source: src('satellites') });
    } else if (l.id === 'wind') {
      if (!d.wind.length) out.push(none());
      for (const w of d.wind.slice(0, TABLE_PER_LAYER)) out.push({ layer: l.id, what: lang === 'ro' ? 'Vânt la 10 m' : 'Wind at 10 m', where: ll(w.lat, w.lng),
        value: `${w.speed.toFixed(1)} m/s ${lang === 'ro' ? 'dinspre' : 'from'} ${Math.round(w.dir)}°`, time: at('wind'), source: src('wind') });
    } else if (l.id === 'aircraft') {
      if (!d.aircraft.length) out.push(none());
      for (const a of pick(d.aircraft, TABLE_PER_LAYER)) out.push({ layer: l.id, what: lang === 'ro' ? 'Avion' : 'Aircraft', where: ll(a.lat, a.lng),
        value: [a.altFt === null ? null : `${lang === 'ro' ? 'altitudine' : 'altitude'} ${a.altFt} ft`, a.track === null ? null : `${lang === 'ro' ? 'direcție' : 'track'} ${a.track}°`].filter(Boolean).join(', ') || (lang === 'ro' ? 'fără detalii' : 'no detail'), time: at('aircraft'), source: src('aircraft') });
    } else if (l.id === 'fires') {
      if (!d.fires.length) out.push(none());
      for (const f of d.fires.slice(0, TABLE_PER_LAYER)) out.push({ layer: l.id, what: lang === 'ro' ? 'Punct termic detectat (nu incendiu confirmat)' : 'Detected hotspot (not a confirmed fire)', where: ll(f.lat, f.lng),
        value: `${f.frp === null ? (lang === 'ro' ? 'putere necunoscută' : 'power unknown') : `FRP ${f.frp} MW`}, ${lang === 'ro' ? 'încredere' : 'confidence'} ${f.conf === 'h' ? (lang === 'ro' ? 'mare' : 'high') : 'nominal'}`, time: f.time.replace('T', ' ').replace('Z', ' UTC'), source: src('fires') });
    } else if (l.id === 'air') {
      if (!d.air.length) out.push(none());
      for (const c of [...d.air].sort((x, y) => y.pm25 - x.pm25 || x.lat - y.lat || x.lng - y.lng).slice(0, TABLE_PER_LAYER)) out.push({ layer: l.id, what: lang === 'ro' ? 'PM2.5, senzori cetățeni (neoficial)' : 'PM2.5, citizen sensors (not official)', where: `${ll(c.lat, c.lng)} (1°)`,
        value: `${c.pm25.toFixed(1)} µg/m³, ${lang === 'ro' ? 'mediană din' : 'median of'} ${c.n} ${lang === 'ro' ? 'senzori' : 'sensors'}, ${pm25Band(c.pm25, lang)}`, time: at('air'), source: src('air') });
    } else if (l.id === 'ships') {
      if (!d.ships.length) out.push(none());
      for (const s of pick(d.ships, TABLE_PER_LAYER)) out.push({ layer: l.id, what: lang === 'ro' ? 'Navă (AIS, doar Finlanda)' : 'Vessel (AIS, Finland only)', where: ll(s.lat, s.lng),
        value: [s.sog === null ? null : `${s.sog} kn`, s.cog === null ? null : `${lang === 'ro' ? 'drum' : 'course'} ${s.cog}°`].filter(Boolean).join(', ') || (lang === 'ro' ? 'fără detalii' : 'no detail'), time: at('ships'), source: src('ships') });
    } else if (l.id === 'daily-imagery') {
      out.push({ layer: l.id, what: label, where: lang === 'ro' ? 'întregul glob (tile-uri)' : 'the whole globe (tiles)', value: `MODIS Terra, ${d.imageryDay}`, time: d.imageryDay, source: src('daily-imagery') });
    } else if (l.id === 'night-lights') {
      out.push({ layer: l.id, what: label, where: lang === 'ro' ? 'întregul glob (tile-uri)' : 'the whole globe (tiles)', value: lang === 'ro' ? 'compozit Black Marble, fără dată' : 'Black Marble composite, undated', time: '-', source: src('night-lights') });
    }
  }
  return out;
}

// ---- recorded snapshots for a clip: an export plays these and calls nothing ----
export interface GlobalFixture { clock: string; quakes: Quake[]; satellites: SatFixture | null; wind: WindPoint[]; aircraft?: Aircraft[]; fires?: Fire[]; air?: AirCell[]; ships?: Ship[]; imageryDay: string; readAt: Record<string, string | null> }
export const recordGlobal = (d: GlobeData, satellites: SatFixture | null): GlobalFixture => ({
  clock: d.clock.toISOString(), quakes: d.quakes, satellites, wind: d.wind, aircraft: d.aircraft, fires: d.fires, air: d.air, ships: d.ships, imageryDay: d.imageryDay,
  readAt: Object.fromEntries(Object.entries(d.readAt).map(([k, v]) => [k, v ? v.toISOString() : null])),
});
