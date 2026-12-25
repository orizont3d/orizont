// M5 - what can be seen from a viewpoint: the line-of-sight area computed on the Copernicus DEM. N9: a live viewshed
// too, computed in the browser on the map's own terrain and draped on the 3D relief in two tones (seen / hidden) from
// the first viewpoint, or from any point a click picks (the variant `lng_lat`); the surveyed polygon stays as a
// contour to compare with.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

/** The visible area's colour: a theme's own `ui['data-viewshed']`, else the accent as before. */
const seenColor = (t: { palette: { accent: string }; ui?: Record<string, string> }) => t.ui?.['data-viewshed'] ?? t.palette.accent;

const vedere: OdModule = {
  id: 'vedere',
  engine: 'g3-terrain',
  title: { ro: 'Vederea', en: 'Sight' },
  question: { ro: 'Ce se vede de aici?', en: 'What can you see from here?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['viewshed'],
  optional: ['terrain'],
  credits: (place) => [place.sources.viewshed?.credit ?? 'copernicus-dem'],
  limits: {
    ro: 'Poligonul și km2 sunt calculate o dată, în limita orașului (OSM), pe pământ gol (Terrain Tiles, ~26 m, reeșantionat pe grila de 30 m), cu ochiul la 2 m (înălțimea standard în studiile de vizibilitate): copacii și clădirile nu sunt în el, deci e o limită de sus. Varianta pe modelul de suprafață Copernicus GLO-30 (cu copaci și clădiri, grosier) e în manifest, alături. Cele două tonuri de pe relief se calculează în browser pe terenul hărții: o previzualizare, nu o măsurătoare.',
    en: 'The polygon and its km2 are computed once, inside the city\'s boundary (OSM), on bare ground (Terrain Tiles, ~26 m, resampled to a 30 m grid), with the eye at 2 m (the standard height in visibility studies): trees and buildings are not in it, so it is an upper bound. The Copernicus GLO-30 surface-model figure (trees and buildings, coarsely) is in the manifest beside it. The two tones on the relief are computed in the browser on the map\'s own terrain: a preview, not a survey.',
  },
  /** Any click on the map looks from there (the live viewshed); the variant is the point. */
  pick: { layer: '*', variant: (p) => `${Number(p.lng).toFixed(4)}_${Number(p.lat).toFixed(4)}`, picked: (v) => !!v },
  layers: (t) => [
    {
      id: 'vedere', type: 'fill', source: 'viewshed', 'source-layer': 'viewshed',
      paint: { 'fill-color': seenColor(t), 'fill-opacity': t.mode === 'dark' ? 0.12 : 0.1 },
    },
    {
      id: 'vedere-contur', type: 'line', source: 'viewshed', 'source-layer': 'viewshed',
      paint: { 'line-color': seenColor(t), 'line-width': 1.6, 'line-opacity': 0.9, 'line-dasharray': [3, 1.5] },
    },
  ],
  legend: (t) => [
    { label: { ro: 'se vede de aici (live, pe relieful hartii)', en: 'seen from here (live, on the map\'s terrain)' }, color: seenColor(t), kind: 'fill' },
    { label: { ro: 'ascuns de relief', en: 'hidden by the relief' }, color: t.mode === 'dark' ? '#0b0e18' : '#2a3140', kind: 'fill' },
    { label: { ro: 'zona vizibilă calculată (pământ gol, ochiul la 2 m, în oraș)', en: 'computed visible area (bare ground, eye at 2 m, inside the city)' }, color: seenColor(t), kind: 'dashed' },
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:vedere') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), name: p.name ?? null, name_ro: p.name_ro ?? null, km2: p.km2 ?? null, height: p.height ?? null });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Punctele de vedere și cât se vede din fiecare', en: 'Viewpoints and how much each one sees' },
    columns: [
      { key: 'label', label: { ro: 'De pe', en: 'From' } },
      { key: 'km2', label: { ro: 'Vizibil (km2)', en: 'Visible (km2)' }, format: 'number' },
      { key: 'height', label: { ro: 'Inaltimea ochiului (m)', en: 'Eye height (m)' }, format: 'number' },
    ],
    rows: rows.map((r) => ({ ...r, label: (lang === 'ro' ? r.name_ro : r.name) ?? r.id })),
  }),
  // One polygon per viewpoint: the count of them is not the story, the area seen is.
  counted: false,
  headline: (total) => {
    const km2 = Object.entries(total.stats).filter(([k, v]) => k.endsWith('_km2') && typeof v === 'number').reduce((a, [, v]) => a + (v as number), 0);
    return km2 > 0 ? { label: { ro: 'vazut din punctele de vedere', en: 'seen from the viewpoints' }, value: km2, unit: 'km2' } : null;
  },
  stats: (rows): Stat[] => [
    { label: { ro: 'Puncte de vedere in zona', en: 'Viewpoints in view' }, value: rows.length },
    { label: { ro: 'Suprafata vizibila (total)', en: 'Visible area (total)' }, value: rows.reduce((a, r) => a + Number(r.km2 ?? 0), 0), unit: 'km2' },
  ],
  story: (s, p, lang, variant) => {
    const base = lang === 'ro'
      ? `${p.name.ro}: ${s[1].value} km2 se vad din ${s[0].value} ${Number(s[0].value) === 1 ? 'punct de vedere' : 'puncte de vedere'}.`
      : `${p.name.en}: ${s[1].value} km2 can be seen from ${s[0].value} ${Number(s[0].value) === 1 ? 'viewpoint' : 'viewpoints'}.`;
    if (!variant) return base;
    return lang === 'ro' ? `${base} Relieful arată ce se vede din punctul ales (${variant.replace('_', ', ')}).` : `${base} The relief shows what is seen from the chosen point (${variant.replace('_', ', ')}).`;
  },
};

export default vedere;
