// NASA FIRMS detections (VIIRS 375 m) around the place, hexagons counting them at the small zooms (Chris Holmes's 600
// M fires), single fires closer in, sized by their radiative power (FRP) and as opaque as the detection is certain;
// the count per month under the layer (the manifest's series). Cluj: Romania 2020-2025, the stubble burning of spring
// and autumn. Manhattan: Quebec and the north-east in 2023, the smoke of June.
import type { OdModule, Row, Stat } from '@orizont3d/viewer/core/module.ts';

const HOT = ['#fde68a', '#f59e0b', '#dc2626', '#7f1d1d'];
const HEX_UNTIL = 7;

const incendii: OdModule = {
  id: 'incendii',
  engine: 'g4-environment',
  title: { ro: 'Focurile văzute din spațiu', en: 'Fires seen from space' },
  question: { ro: 'Unde și când ard câmpurile și pădurile din jur?', en: 'Where and when do the fields and forests around burn?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['fires'],
  credits: (place) => [place.sources.fires?.credit ?? 'firms'],
  variants: [
    { id: 'auto', label: { ro: 'Hexagoane, apoi puncte', en: 'Hexagons, then points' } },
    { id: 'hex', label: { ro: 'Doar hexagoane', en: 'Hexagons only' } },
    { id: 'puncte', label: { ro: 'Doar puncte', en: 'Points only' } },
  ],
  limits: {
    ro: 'Detecții de căldură ale satelitului VIIRS (375 m), produs în timp aproape real: NU de calitate științifică. Un punct poate fi un foc de miriște, de pădure sau altceva fierbinte; norii ascund focuri. Sursele fixe (fabrici) sunt scoase.',
    en: 'Heat detections by the VIIRS satellite (375 m), a near real time product: NOT science quality. A point can be a stubble, forest or other hot fire; clouds hide fires. Fixed sources (factories) are left out.',
  },
  layers: (t, variant) => {
    const hexMax = variant === 'hex' ? 24 : variant === 'puncte' ? 0 : HEX_UNTIL;
    const ptMin = variant === 'puncte' ? 0 : variant === 'hex' ? 24 : HEX_UNTIL;
    return [
      ...(hexMax > 0 ? [{
        id: 'incendii-hex', type: 'fill' as const, source: 'fires', 'source-layer': 'hex', maxzoom: hexMax,
        paint: { 'fill-color': ['interpolate', ['linear'], ['ln', ['+', 1, ['get', 'n']]], 0, HOT[0], 2, HOT[1], 4, HOT[2], 6.5, HOT[3]] as never, 'fill-opacity': 0.72, 'fill-outline-color': t.palette.bg },
      }] : []),
      ...(ptMin < 24 ? [{
        id: 'incendii', type: 'circle' as const, source: 'fires', 'source-layer': 'points', minzoom: ptMin,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'frp']], 0, 1.5, 5, 4, 20, 12] as never,
          'circle-color': ['interpolate', ['linear'], ['get', 'frp'], 2, HOT[0], 10, HOT[1], 50, HOT[2], 300, HOT[3]] as never,
          // Uncertainty as transparency: low, nominal, high confidence.
          'circle-opacity': ['match', ['get', 'conf'], 0, 0.3, 1, 0.65, 0.95] as never,
          'circle-stroke-color': t.mode === 'dark' ? '#000000' : '#ffffff', 'circle-stroke-width': 0.4,
        },
      }] : []),
    ];
  },
  legend: () => [
    { label: { ro: 'foc mic (FRP < 10 MW)', en: 'small fire (FRP < 10 MW)' }, color: HOT[1], kind: 'point' },
    { label: { ro: 'foc mare (FRP > 50 MW)', en: 'large fire (FRP > 50 MW)' }, color: HOT[2], kind: 'point' },
    { label: { ro: 'mai transparent = detecție mai nesigură', en: 'more transparent = less certain detection' }, color: HOT[0], kind: 'point' },
    // The hexagons' colour runs on ln(1 + n): the stops at 0, 2, 4, 6.5 are 1, ~6, ~54, ~660 detections (course audit, V4 / V5).
    { label: { ro: 'hexagon: 1 detecție (scara logaritmică)', en: 'hexagon: 1 detection (log scale)' }, color: HOT[0], kind: 'fill' },
    { label: { ro: 'hexagon: ~6 detecții', en: 'hexagon: ~6 detections' }, color: HOT[1], kind: 'fill' },
    { label: { ro: 'hexagon: ~54 detecții', en: 'hexagon: ~54 detections' }, color: HOT[2], kind: 'fill' },
    { label: { ro: 'hexagon: ~660 detecții și peste', en: 'hexagon: ~660 detections and more' }, color: HOT[3], kind: 'fill' },
  ],
  rows: (features) => {
    const rows: Row[] = [];
    const seen = new Set<string>();
    for (const f of features) {
      if (f.layer.id !== 'od:incendii') continue;
      const p = f.properties as Record<string, number | string>;
      const [x, y] = (f.geometry as unknown as { coordinates: [number, number] }).coordinates;
      const id = `${p.date}/${x.toFixed(4)}/${y.toFixed(4)}`;
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push({ id, date: String(p.date), frp: Number(p.frp), conf: Number(p.conf), night: Number(p.night) });
    }
    return rows.sort((a, b) => Number(b.frp) - Number(a.frp));
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Detecțiile din zona vizibilă, cele mai puternice întâi', en: 'Detections in view, the strongest first' },
    columns: [{ key: 'date', label: { ro: 'Data', en: 'Date' } }, { key: 'frp', label: { ro: 'Putere (MW)', en: 'Power (MW)' } }, { key: 'certainty', label: { ro: 'Încredere', en: 'Confidence' } }, { key: 'when', label: { ro: 'Zi / noapte', en: 'Day / night' } }],
    rows: rows.slice(0, 200).map((r) => ({
      id: r.id, date: r.date, frp: r.frp,
      certainty: [lang === 'ro' ? 'scăzută' : 'low', lang === 'ro' ? 'normală' : 'nominal', lang === 'ro' ? 'ridicată' : 'high'][Number(r.conf)] ?? '-',
      when: Number(r.night) ? (lang === 'ro' ? 'noapte' : 'night') : (lang === 'ro' ? 'zi' : 'day'),
    })),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Detecții în zonă (punctele vizibile)', en: 'Detections in view (points shown)' }, value: rows.length },
    { label: { ro: 'Cel mai puternic foc', en: 'Strongest fire' }, value: rows.length ? Math.round(Number(rows[0].frp)) : null, unit: 'MW' },
  ],
  story: (s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ${s[0].value} detecții de foc din satelit în zona vizibilă; cel mai puternic, ${s[1].value ?? '-'} MW.` : `${p.name.en}: ${s[0].value} satellite fire detections in view; the strongest, ${s[1].value ?? '-'} MW.`),
};

export default incendii;
