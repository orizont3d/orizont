// Our road-class noise estimate as 5 dB bands,
// drawn exactly as the official isophones beside it (one fill per band, the same opacity, under the buildings), in the
// colours of our own legend. The bands come from our 25 m grid (pipeline/sources/noise_bands.py, gdal_contour), an
// estimate by road class, not a measurement.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const BANDS: [number, string][] = [[50, '#e8f3c6'], [55, '#c9d94a'], [60, '#f2b134'], [65, '#f26b3a'], [70, '#e5484d'], [75, '#b4186b']];
const colour = ['step', ['get', 'db'], BANDS[0][1], ...BANDS.slice(1).flatMap(([b, c]) => [b, c])];

const zgomotBenzi: OdModule = {
  id: 'zgomot-benzi',
  engine: 'g4-environment',
  certainty: 'foreseeable',
  title: { ro: 'Zgomotul estimat, in benzi de 5 dB', en: 'Estimated noise, in 5 dB bands' },
  question: { ro: 'Unde ar fi străzile zgomotoase, după clasa drumului?', en: 'Where would the streets be loud, by road class?' },
  appliesTo: ['oras'],
  requires: ['noise-bands'],
  credits: () => ['noise-estimate'],
  limits: {
    ro: 'Estimare după clasa drumului din OpenStreetMap, pe o grilă de 25 m, în benzi de 5 dB (izolinii GDAL); nu măsurători, nu hartă oficială.',
    en: 'An estimate by OpenStreetMap road class, on a 25 m grid, in 5 dB bands (GDAL isophones); not measurements, not the official map.',
  },
  layers: () => [
    { id: 'zgomot-benzi', type: 'fill', source: 'noise-bands', 'source-layer': 'bands', minzoom: 11,
      paint: { 'fill-color': colour as never, 'fill-opacity': 0.35 } },
  ],
  legend: () => BANDS.map(([b, c], i) => ({ label: { ro: i === BANDS.length - 1 ? `${b} dB si peste` : `${b}-${b + 5} dB`, en: i === BANDS.length - 1 ? `${b} dB and over` : `${b}-${b + 5} dB` }, color: c, kind: 'fill' as const })),
  rows: (features) => {
    const by = new Map<number, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:zgomot-benzi') continue;
      const db = Number((f.properties as Record<string, number>).db);
      const r = by.get(db) ?? { id: String(db), db, polygons: 0 };
      r.polygons = Number(r.polygons) + 1;
      by.set(db, r);
    }
    return [...by.values()].sort((a, b) => Number(b.db) - Number(a.db));
  },
  listView: (rows) => ({
    caption: { ro: 'Benzile estimarii in zona vizibila', en: 'The estimate\'s bands in view' },
    columns: [{ key: 'db', label: { ro: 'Banda (dB)', en: 'Band (dB)' }, format: 'number' }, { key: 'polygons', label: { ro: 'Poligoane in vedere', en: 'Polygons in view' }, format: 'number' }],
    rows,
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Banda cea mai zgomotoasa in vedere', en: 'The loudest band in view' }, value: rows.length ? Number(rows[0].db) : null, unit: 'dB' },
  ],
  story: (s, p, lang) => (s[0].value === null ? '' : lang === 'ro'
    ? `${p.name.ro}, estimarea după clasa drumului: în vedere, cea mai zgomotoasă bandă e ${s[0].value} dB. Nu sunt măsurători.`
    : `${p.name.en}, the road-class estimate: in view, the loudest band is ${s[0].value} dB. Not measurements.`),
};

export default zgomotBenzi;
