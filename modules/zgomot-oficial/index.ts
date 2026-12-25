// The official noise isophones of Cluj-Napoca (level B: not declared, reused under Law 179/2022 after a written request, 871215/2026, unanswered; removed if the city asks): the 2026 noise
// action plan's Annex 8 (VIBROCOMP), urban road traffic, in 5 dB bands, day-evening-night (Lzsn) or night (Ln). They are
// the plan's scenario AFTER its measures, computed by a model, not measurements; the legend and the limits say so.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const RAMP = ['#e8f3c6', '#c9d94a', '#f2b134', '#f26b3a', '#e5484d', '#b4186b', '#5e0b45'];
const BANDS = [50, 55, 60, 65, 70, 75, 80];
const period = (v?: string) => (v === 'noapte' ? 'Ln' : 'Lzsn');
const colour = ['step', ['get', 'db'], RAMP[0], ...BANDS.slice(1).flatMap((b, i) => [b, RAMP[i + 1]])];

const zgomotOficial: OdModule = {
  id: 'zgomot-oficial',
  engine: 'p3-scenario',
  certainty: 'likely',
  title: { ro: 'Zgomotul din planul de acțiune (oficial, un model)', en: 'Noise from the action plan (official, a model)' },
  question: { ro: 'Unde ar rămâne străzile zgomotoase după măsurile planului?', en: 'Where would the streets stay loud after the plan\'s measures?' },
  appliesTo: ['oras'],
  requires: ['noise-pa'],
  credits: () => ['cluj-noise-pa'],
  variants: [
    { id: 'zi', label: { ro: 'Zi-seara-noapte (Lzsn)', en: 'Day-evening-night (Lden)' } },
    { id: 'noapte', label: { ro: 'Noaptea (Ln)', en: 'Night (Lnight)' } },
  ],
  limits: {
    ro: 'Scenariul planului de actiune 2026 DUPA masuri, calculat de VIBROCOMP din modelul de transport PMUD; nu sunt masuratori si nu e situatia din 2021. Doar traficul rutier urban (fara DN / DJ, tramvai, industrie). Refolosit în baza Legii 179/2022 după cererea scrisă 871215/2026, fără răspuns; retras dacă Primăria cere.',
    en: 'The 2026 action plan\'s scenario AFTER its measures, computed by VIBROCOMP from the PMUD transport model; not measurements and not the 2021 situation. Urban road traffic only (no national / county roads, tram, industry). Reused under Law 179/2022 after a written request (871215/2026), unanswered; removed if the city asks.',
  },
  layers: (_t, variant) => [
    { id: 'zgomot-oficial', type: 'fill', source: 'noise-pa', 'source-layer': 'noise', minzoom: 11, filter: ['all', ['==', ['get', 'period'], period(variant)], ['>=', ['get', 'db'], 50]] as never,
      // One opacity on every band (the official isophones as published, not recoloured, each band weighed as its
      // legend swatch); the pale 50-55 dB band is the plan's own colour. 0.25, lower on every band alike, so the dark
      // map shows through.
      paint: { 'fill-color': colour as never, 'fill-opacity': 0.35 } },
  ],
  // With no variant chosen (a clip whose step switches Ln -> Lzsn on its clock, core/sound-clip.ts) the bands name no
  // indicator: the clip's own line names the one on screen, so the legend never says the other.
  legend: (_t, variant) => BANDS.map((b, i) => ({ label: variant ? { ro: `${b}-${b + 5} dB ${period(variant)}`, en: `${b}-${b + 5} dB ${period(variant) === 'Ln' ? 'Lnight' : 'Lden'}` } : { ro: `${b}-${b + 5} dB`, en: `${b}-${b + 5} dB` }, color: RAMP[i], kind: 'fill' as const })),
  rows: (features) => {
    const by = new Map<number, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:zgomot-oficial') continue;
      const db = Number((f.properties as Record<string, number>).db);
      const r = by.get(db) ?? { id: String(db), db, polygons: 0 };
      r.polygons = Number(r.polygons) + 1;
      by.set(db, r);
    }
    return [...by.values()].sort((a, b) => Number(b.db) - Number(a.db));
  },
  listView: (rows) => ({
    caption: { ro: 'Benzile de zgomot in zona vizibila (scenariul planului)', en: 'The noise bands in view (the plan\'s scenario)' },
    columns: [{ key: 'db', label: { ro: 'Banda (dB)', en: 'Band (dB)' }, format: 'number' }, { key: 'polygons', label: { ro: 'Poligoane in vedere', en: 'Polygons in view' }, format: 'number' }],
    rows,
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Banda cea mai zgomotoasa in vedere', en: 'The loudest band in view' }, value: rows.length ? Number(rows[0].db) : null, unit: 'dB' },
  ],
  story: (s, p, lang) => (s[0].value === null ? '' : lang === 'ro'
    ? `${p.name.ro}, scenariul planului de actiune 2026: in vedere, cea mai zgomotoasa banda e ${s[0].value} dB. Nu sunt masuratori.`
    : `${p.name.en}, the 2026 action plan's scenario: in view, the loudest band is ${s[0].value} dB. Not measurements.`),
};

export default zgomotOficial;
