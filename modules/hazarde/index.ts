// The hazards module, first part (M1a): one earthquake as a map a resident can read, for the whole country. What
// people reported feeling (USGS Did You Feel It?, 10 km cells colored by the community intensity CDI), the cities with
// their own value and the number of reports behind it, the epicenters of each agency (USGS solid, the others hollow)
// and the place of the 1986 earthquake (a dashed marker ring). Sober by design: one sequential ramp in one hue family,
// no glow, no animation, no alarm red. A cell with few reports is drawn paler (uncertainty as transparency) and keeps
// a full outline, so it stays visible. CDI is a measure of what people said, not of shaking measured by instruments
// and not of damage; "no reports" is not "no shaking". The seconds between the waves are a model (iasp91), labeled as
// such.
import type { LegendItem, OdModule, Row, Stat } from '@orizont3d/viewer/core/module.ts';
import { contrast } from '@orizont3d/viewer/core/color.ts';
import { todayColor } from '@orizont3d/viewer/core/quake-pulses.ts';

/** CDI 1..5, one violet-blue family (the atmosphere's 0x8e86c0 and the secondary blues),
 *  lightness monotone, so what was felt never reads as a magnitude (the red sparks) nor as last night's event (the
 *  orange). On a dark ground the ramp runs from a dim indigo to a pale lavender (more felt = brighter); on a light
 *  ground from a mid violet to near black (more felt = darker). Contrast against the ground, at the cell opacity, is
 *  checked for every theme in apps/viewer/src/core/hazard-ramp.test.ts. */
// The lowest shade raised (from #786ec6) so it holds 3:1 over the brightest of the night lights (#3f3f3f)
export const CDI_RAMP_DARK = ['#958cd6', '#aaa2e2', '#bdb7ec', '#d4cff3', '#eeeaff'];
export const CDI_RAMP_LIGHT = ['#6a5fb5', '#584da0', '#463c88', '#352c6e', '#241d52'];
export const CDI_STOPS = [1, 2, 3, 4, 5];
export const CELL_OPACITY = 0.9;
/** A cell with fewer reports than the event's threshold (manifest quake.dyfi_min_reports, 5): the same color, paler. */
export const FEW_OPACITY = 0.38;

const lang = (): 'en' | 'ro' => (typeof document !== 'undefined' && document.documentElement.lang === 'ro' ? 'ro' : 'en');

function blend(fg: string, bg: string, a: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const f = p(fg), b = p(bg);
  return `#${f.map((v, i) => Math.round(a * v + (1 - a) * b[i]).toString(16).padStart(2, '0')).join('')}`;
}

/** The ramp whose lowest class reads best against the theme's ground (the colors as drawn: blended at the cell opacity). */
export function rampFor(bg: string): string[] {
  const lowest = (r: string[]) => contrast(blend(r[0], bg, CELL_OPACITY), bg);
  return lowest(CDI_RAMP_DARK) >= lowest(CDI_RAMP_LIGHT) ? CDI_RAMP_DARK : CDI_RAMP_LIGHT;
}

const cdiColor = (ramp: string[]) => ['interpolate', ['linear'], ['coalesce', ['get', 'cdi'], 1], ...CDI_STOPS.flatMap((s, i) => [s, ramp[i]])] as never;

const SRC_CELLS = 'quake';
const SRC_POINTS = 'quake-points';
const MODEL = 'iasp91';

type P = Record<string, string | number | boolean | null>;
const num = (v: unknown, d = 1) => (typeof v === 'number' ? v.toFixed(d) : '-');
const dec = (s: string, l: 'ro' | 'en') => (l === 'ro' ? s.replace('.', ',') : s);

/** The felt value of a city as words (the scale's word, no CDI value): "light, 19 reports", "too few reports (3)", "no reports". */
const WORDS = { ro: ['nesimțit', 'slab', 'ușor', 'moderat', 'puternic', 'foarte puternic'], en: ['not felt', 'weak', 'light', 'moderate', 'strong', 'very strong'] };
/** USGS ShakeMap wording by rounded intensity: I not felt, II-III weak, IV light, V moderate, VI strong, VII+ very strong. */
export const feltWord = (cdi: number, l: 'ro' | 'en') => { const k = Math.round(cdi); return WORDS[l][k <= 1 ? 0 : k <= 3 ? 1 : k === 4 ? 2 : k === 5 ? 3 : k === 6 ? 4 : 5]; };
export function feltText(p: P, l: 'ro' | 'en'): string {
  const n = Number(p.cdi_n ?? 0);
  const reports = l === 'ro' ? (n === 1 ? '1 raportare' : `${n} raportări`) : (n === 1 ? '1 report' : `${n} reports`);
  if (!n || p.cdi === null || p.cdi === undefined) return l === 'ro' ? 'fără raportări' : 'no reports';
  if (p.few) return l === 'ro' ? `prea puține raportări (${n})` : `too few reports (${n})`;
  return `${feltWord(Number(p.cdi), l)}, ${reports}`;
}

const hazarde: OdModule = {
  id: 'hazarde',
  engine: 'g4-environment',
  title: { ro: 'Hazarde: cutremure', en: 'Hazards: earthquakes' },
  question: { ro: 'Ce s-a simțit la mine și ce fac acum?', en: 'What was felt where I live, and what do I do now?' },
  appliesTo: ['tara'],
  requires: [SRC_CELLS],
  optional: [SRC_POINTS],
  credits: (place) => ['usgs-dyfi', 'usgs-comcat', 'emsc', 'gfz', 'infp'].filter((k) => place.credits[k]),
  certainty: 'likely',
  notice: {
    ro: 'Raportările oamenilor, nu măsurători cu aparate. Fiecare celulă de 10 km spune ce au raportat voluntarii care au completat chestionarul; unde sunt puține raportări, valoarea este nesigură (celula e mai pală). Fără raportări nu înseamnă că nu s-a simțit nimic, iar „s-a simțit” nu înseamnă „a produs pagube”. Pentru sfaturi, urmează sursele oficiale (IGSU, DSU, INFP).',
    en: 'People\'s reports, not instrument readings. Each 10 km cell says what the volunteers who filled in the questionnaire reported; where reports are few, the value is uncertain (the cell is paler). No reports does not mean nothing was felt, and felt does not mean damage. For advice, follow the official sources (IGSU, DSU, INFP).',
  },
  cartoucheNote: { ro: 'Raportări ale oamenilor, nu măsurători', en: 'Felt reports, not instruments' },
  limits: {
    ro: 'USGS „Did You Feel It?” (DYFI) adună chestionare voluntare: un eșantion care se alege singur, deci zonele rurale și montane au puține răspunsuri, iar o celulă cu 3 răspunsuri este o anecdotă, nu o măsurătoare. Lipsa raportărilor nu înseamnă lipsa zguduirii, iar „s-a simțit” nu înseamnă pagube. Magnitudinile diferă după agenție și tip (Mw, ML) și sunt toate arătate, niciuna mediată. Secundele dintre unde vin din modelul iasp91, calculate de la producerea cutremurului, nu de la o alertă.',
    en: 'USGS Did You Feel It? (DYFI) collects voluntary questionnaires: a self-selected sample, so rural and mountain areas have few responses, and a cell with 3 responses is an anecdote, not a measurement. No reports is not the same as no shaking, and felt is not damage. Magnitudes differ by agency and type (Mw, ML); all are shown, none averaged. The seconds between the waves come from the iasp91 model, from the start of the earthquake, not from an alert.',
  },
  simulation: {
    ro: [
      `Secundele dintre unda P și unda S sunt calculate cu modelul seismologic standard ${MODEL}, nu măsurate la fața locului.`,
      'Modelul nu cunoaște solul de sub fiecare oraș; hipocentrele diferă după agenție (116-140 km adâncime), iar intervalul se vede în listă.',
      'Nu este o avertizare: timpii sunt de la producerea cutremurului, nu de la momentul unei alerte.',
    ],
    en: [
      `The seconds between the P wave and the S wave are computed with the standard seismological model ${MODEL}, not measured on site.`,
      'The model does not know the ground under each city; hypocenters differ by agency (116-140 km deep), and the range is in the list.',
      'It is not a warning: the times run from the start of the earthquake, not from the moment of an alert.',
    ],
  },
  layers: (t) => {
    const ramp = rampFor(t.palette.bg);
    const ink = t.palette.ink, today = todayColor(t);
    const cellsShown = t.hazards?.cells === false ? 'none' as const : 'visible' as const;
    const font = t.fonts?.labels ?? ['Noto Sans Regular'];
    const felt = ['case',
      ['==', ['coalesce', ['get', 'cdi_n'], 0], 0], lang() === 'ro' ? 'fără raportări' : 'no reports',
      ['get', 'few'], ['concat', lang() === 'ro' ? 'prea puține raportări (' : 'too few reports (', ['to-string', ['get', 'cdi_n']], ')'],
      ['concat', ['step', ['round', ['get', 'cdi']], WORDS[lang()][0], 2, WORDS[lang()][1], 4, WORDS[lang()][2], 5, WORDS[lang()][3], 6, WORDS[lang()][4], 7, WORDS[lang()][5]], ', ', ['to-string', ['get', 'cdi_n']],
        ['case', ['==', ['get', 'cdi_n'], 1], lang() === 'ro' ? ' raportare' : ' report', lang() === 'ro' ? ' raportări' : ' reports']],
    ];
    return [
      // The 10 km cells of USGS DYFI as they are (no regrouping): the fill by CDI, paler where reports are few.
      // A theme may turn the squares off (theme.hazards.cells false: the story's Art theme, where they never show).
      { id: 'hazarde-celule', type: 'fill', source: SRC_CELLS, layout: { visibility: cellsShown },
        paint: { 'fill-color': cdiColor(ramp), 'fill-opacity': ['case', ['get', 'few'], FEW_OPACITY, CELL_OPACITY] as never } },
      // The outline in the cell's own color at full opacity: a pale cell keeps its edge (3:1 or more on the ground).
      { id: 'hazarde-celule-contur', type: 'line', source: SRC_CELLS, layout: { visibility: cellsShown },
        paint: { 'line-color': cdiColor(ramp), 'line-width': 0.6, 'line-opacity': 1 } },
      // 1986: a dashed ring with a real radius (10 km), a marker of the place and not a damage area.
      { id: 'hazarde-1986', type: 'line', source: SRC_POINTS, filter: ['==', ['get', 'kind'], 'reference-ring'],
        paint: { 'line-color': ink, 'line-width': 1.4, 'line-dasharray': [2, 2] } },
      // The epicenter of each agency: USGS (preferred) solid, the others hollow; the location differs by agency. In the
      // theme's "today" color, as last night's event is drawn everywhere in the story.
      { id: 'hazarde-epicentre', type: 'circle', source: SRC_POINTS, filter: ['==', ['get', 'kind'], 'epicenter'],
        paint: {
          'circle-radius': ['case', ['get', 'preferred'], 4.5, 4] as never,
          'circle-color': ['case', ['get', 'preferred'], today, t.palette.bg] as never, 'circle-opacity': ['case', ['get', 'preferred'], 1, 0] as never,
          'circle-stroke-color': ['case', ['get', 'preferred'], t.palette.bg, today] as never, 'circle-stroke-width': ['case', ['get', 'preferred'], 1, 1.6] as never,
        } },
      // The cities: a filled circle where the cell has enough reports, a hollow one where there are few or none.
      { id: 'hazarde-orase', type: 'circle', source: SRC_POINTS, filter: ['==', ['get', 'kind'], 'city'],
        paint: {
          'circle-radius': 4,
          'circle-color': ['case', ['any', ['get', 'few'], ['==', ['coalesce', ['get', 'cdi_n'], 0], 0]], t.palette.bg, ink] as never,
          'circle-stroke-color': ink, 'circle-stroke-width': 1.6,
        } },
      { id: 'hazarde-orase-nume', type: 'symbol', source: SRC_POINTS, filter: ['==', ['get', 'kind'], 'city'],
        layout: {
          'text-field': ['format', ['get', lang() === 'ro' ? 'name_ro' : 'name_en'], { 'font-scale': 1 }, '\n', {}, felt, { 'font-scale': 0.85 }] as never,
          'text-font': font, 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.7], 'text-max-width': 12,
          'text-allow-overlap': false, 'symbol-sort-key': ['get', 'epi_km'] as never,
        },
        paint: { 'text-color': ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.8 } },
    ];
  },
  legend: (t): LegendItem[] => {
    const ramp = rampFor(t.palette.bg);
    const ink = t.palette.ink;
    return [
      { label: { ro: 'abia simțit (raportat de oameni)', en: 'barely felt (reported by people)' }, color: ramp[0], kind: 'fill' },
      { label: { ro: 'slab', en: 'weak' }, color: ramp[1], kind: 'fill' },
      { label: { ro: 'slab, clar în interior', en: 'weak, clearly indoors' }, color: ramp[2], kind: 'fill' },
      { label: { ro: 'ușor', en: 'light' }, color: ramp[3], kind: 'fill' },
      { label: { ro: 'moderat și peste', en: 'moderate and up' }, color: ramp[4], kind: 'fill' },
      { label: { ro: 'celulă mai pală: sub 5 raportări, valoare nesigură', en: 'paler cell: fewer than 5 reports, uncertain value' }, color: ramp[2], kind: 'fill' },
      { label: { ro: 'fără culoare: nicio raportare (nu înseamnă că nu s-a simțit)', en: 'no color: no reports (not the same as not felt)' }, color: ink, kind: 'line' },
      { label: { ro: 'oraș cu destule raportări (cerc plin)', en: 'city with enough reports (filled circle)' }, color: ink, kind: 'point' },
      { label: { ro: 'oraș cu puține sau fără raportări (cerc gol)', en: 'city with few or no reports (hollow circle)' }, color: t.palette.bg, kind: 'point' },
      { label: { ro: 'epicentru USGS (plin); celelalte agenții, goale', en: 'USGS epicenter (solid); other agencies, hollow' }, color: todayColor(t), kind: 'point' },
      { label: { ro: '1986, Mw 7,2, la aceeași adâncime: inel marcaj de 10 km, nu zonă de pagube', en: '1986, Mw 7.2, same depth: a 10 km marker ring, not a damage area' }, color: ink, kind: 'dashed' },
    ];
  },
  gradient: (t) => ({ colors: rampFor(t.palette.bg), ticks: ['1', '2', '3', '4', '5'], unit: 'CDI' }),
  fullList: {
    file: 'hazard-us7000tyw8-cities.json',
    caption: { ro: `Toate orașele din listă: simțit, distanță și secundele dintre unde (model: ${MODEL})`, en: `Every listed city: felt value, distance and the seconds between the waves (model: ${MODEL})` },
    columns: [
      { key: 'label', label: { ro: 'Orașul', en: 'City' } },
      { key: 'felt', label: { ro: 'Simțit (CDI, raportări)', en: 'Felt (CDI, reports)' } },
      { key: 'epi', label: { ro: 'Distanța până la epicentru (km)', en: 'Distance to the epicenter (km)' } },
      { key: 'p', label: { ro: `Unda P (s, model: ${MODEL})`, en: `P wave (s, model: ${MODEL})` } },
      { key: 's', label: { ro: `Unda S (s, model: ${MODEL})`, en: `S wave (s, model: ${MODEL})` } },
      { key: 'sp', label: { ro: `S minus P (s, model: ${MODEL})`, en: `S minus P (s, model: ${MODEL})` } },
    ],
    row: (r, l) => cityRow(r, l),
  },
  rows: (features) => {
    const seen = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:hazarde-orase') continue;
      const p = f.properties as P;
      if (!seen.has(String(p.id))) seen.set(String(p.id), { id: String(p.id), name_ro: String(p.name_ro), name_en: String(p.name_en), cdi: (p.cdi as number | null) ?? null, cdi_n: Number(p.cdi_n ?? 0), few: p.few ? 1 : 0, epi_km: Number(p.epi_km), p_s: Number(p.p_s), s_s: Number(p.s_s), sp_s: Number(p.sp_s) });
    }
    return [...seen.values()].sort((a, b) => Number(a.epi_km) - Number(b.epi_km));
  },
  listView: (rows, l) => ({
    caption: { ro: `Orașele din zona vizibilă, de la cel mai apropiat de epicentru (secunde: model ${MODEL})`, en: `Cities in view, nearest the epicenter first (seconds: model ${MODEL})` },
    columns: [
      { key: 'label', label: { ro: 'Orașul', en: 'City' } },
      { key: 'felt', label: { ro: 'Simțit (CDI, raportări)', en: 'Felt (CDI, reports)' } },
      { key: 'epi', label: { ro: 'Distanța (km)', en: 'Distance (km)' } },
      { key: 'p', label: { ro: `Unda P (s, model: ${MODEL})`, en: `P wave (s, model: ${MODEL})` } },
      { key: 's', label: { ro: `Unda S (s, model: ${MODEL})`, en: `S wave (s, model: ${MODEL})` } },
      { key: 'sp', label: { ro: `S minus P (s, model: ${MODEL})`, en: `S minus P (s, model: ${MODEL})` } },
    ],
    rows: rows.map((r) => ({ id: r.id, ...cityRow({ name_ro: r.name_ro, name_en: r.name_en, cdi: r.cdi, cdi_n: r.cdi_n, few: !!r.few, epi_km: r.epi_km, p_s: r.p_s, s_s: r.s_s, sp_s: r.sp_s }, l) })),
  }),
  stats: (rows): Stat[] => {
    const ok = rows.filter((r) => Number(r.cdi_n) > 0 && !r.few);
    return [
      { label: { ro: 'Orașe în zona vizibilă', en: 'Cities in view' }, value: rows.length },
      { label: { ro: 'Cu destule raportări', en: 'With enough reports' }, value: ok.length },
      { label: { ro: 'Fără raportări', en: 'With no reports' }, value: rows.filter((r) => !Number(r.cdi_n)).length },
    ];
  },
  story: (s, p, l) => (l === 'ro'
    ? `${p.name.ro}: ${s[0].value} orașe în zona vizibilă, ${s[1].value} cu destule raportări ale oamenilor și ${s[2].value} fără nicio raportare. Raportări, nu măsurători; fără raportări nu înseamnă că nu s-a simțit.`
    : `${p.name.en}: ${s[0].value} cities in view, ${s[1].value} with enough reports from people and ${s[2].value} with none. Reports, not measurements; no reports does not mean it was not felt.`),
};

/** One city as a table row, in the reader's language; the decimals and the words are written here, not by the table. */
function cityRow(r: Record<string, string | number | boolean | null>, l: 'ro' | 'en'): Record<string, string | number | boolean | null> {
  const nm = l === 'ro' ? r.name_ro : r.name_en;
  return {
    label: String(nm ?? ''), felt: feltText(r as P, l),
    epi: dec(num(r.epi_km), l), p: dec(num(r.p_s), l), s: dec(num(r.s_s), l), sp: dec(num(r.sp_s), l),
  };
}

export default hazarde;
