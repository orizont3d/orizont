// M5 - the ground itself: 3D terrain with hillshade, from open terrain tiles. Sight" (and 21, 26, 29).
import type { OdModule } from '../../apps/viewer/src/core/module.ts';
import { ASPECT_COLORS, FLAT, GEOMORPHONS, SLOPE_CLASSES } from '../../apps/viewer/src/core/relief-classes.ts';

const DIRS = { ro: ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };

const relief: OdModule = {
  id: 'relief',
  engine: 'g3-terrain',
  title: { ro: 'Relieful', en: 'Terrain' },
  question: { ro: 'Pe ce sta orasul?', en: 'What does the city stand on?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['terrain'],
  credits: (place) => [place.sources.terrain?.credit ?? 'terrain'],
  terrain: 1.3,
  recipe: {
    kind: 'terrain',
    caption: { ro: 'Un tile de teren pe drumul lui spre harta', en: 'One terrain tile on its way to the map' },
    steps: [{ ro: 'Inaltimi', en: 'Heights' }, { ro: '+ Culoare', en: '+ Color' }, { ro: '+ Umbrire', en: '+ Hillshade' }],
  },
  layers: (t) => [{
    id: 'relief-umbra', type: 'hillshade', source: 'terrain',
    paint: {
      'hillshade-exaggeration': t.mode === 'dark' ? 0.35 : 0.5,
      'hillshade-shadow-color': t.fx?.hillshade?.shadow || (t.mode === 'dark' ? '#000000' : '#5b6170'),
      // On a dark map the lit slopes brighten from z15, so the relief reads close up and tilted.
      'hillshade-highlight-color': t.fx?.hillshade?.highlight || (t.mode === 'dark' ? ['interpolate', ['linear'], ['zoom'], 15, '#3a4356', 17, '#5d7290'] as never : '#ffffff'),
      'hillshade-accent-color': t.fx?.hillshade?.accent || (t.mode === 'dark' ? '#0b0e18' : '#9aa3b5'),
    },
  }],
  // With fx.relief.mode slope / aspect the legend gives the classes of the analysis drawn over the map.
  legend: (t) => {
    const mode = t.fx?.relief?.mode;
    if (mode === 'slope') return SLOPE_CLASSES.map(([d, color], i) => ({ label: { ro: `panta ${i ? SLOPE_CLASSES[i - 1][0] : 0}-${d === 90 ? '90' : d} grade`, en: `slope ${i ? SLOPE_CLASSES[i - 1][0] : 0}-${d === 90 ? '90' : d} degrees` }, color, kind: 'fill' as const }));
    if (mode === 'aspect') return [...ASPECT_COLORS.map((color, i) => ({ label: { ro: `orientat spre ${DIRS.ro[i]}`, en: `facing ${DIRS.en[i]}` }, color, kind: 'fill' as const })), { label: { ro: 'plat', en: 'flat' }, color: FLAT, kind: 'fill' as const }];
    if (mode === 'aspect-slope') return [{ label: { ro: 'culoarea = orientarea, intensitatea = panta', en: 'color = direction, strength = steepness' }, color: ASPECT_COLORS[4], kind: 'fill' as const }, { label: { ro: 'plat', en: 'flat' }, color: FLAT, kind: 'fill' as const }];
    if (mode === 'contours') return [{ label: { ro: 'curbe de nivel (10 m de aproape, mai rare de departe)', en: 'contours (10 m close, sparser further out)' }, color: '#8c6848', kind: 'line' as const }, { label: { ro: 'curba principala, la a cincea', en: 'index contour, every fifth' }, color: '#5c4028', kind: 'line' as const }];
    if (mode === 'tri') return [{ label: { ro: 'teren neted', en: 'smooth ground' }, color: '#fff7ec', kind: 'fill' as const }, { label: { ro: 'teren accidentat (TRI 25 m+)', en: 'rugged ground (TRI 25 m+)' }, color: '#7f0000', kind: 'fill' as const }];
    if (mode === 'tpi') return [{ label: { ro: 'creste, deasupra imprejurimilor', en: 'ridges, above their surroundings' }, color: '#a6611a', kind: 'fill' as const }, { label: { ro: 'vai, sub imprejurimi', en: 'valleys, below their surroundings' }, color: '#016690', kind: 'fill' as const }];
    if (mode === 'curvature') return [{ label: { ro: 'convex (muchii)', en: 'convex (edges)' }, color: '#ffffff', kind: 'fill' as const }, { label: { ro: 'concav (scobituri)', en: 'concave (hollows)' }, color: '#202020', kind: 'fill' as const }];
    if (mode === 'tanaka') return [{ label: { ro: 'curbe luminate spre nord-vest (Tanaka)', en: 'contours lit from the north-west (Tanaka)' }, color: '#ffffff', kind: 'line' as const }, { label: { ro: 'curbe in umbra', en: 'contours in shadow' }, color: '#14141e', kind: 'line' as const }];
    if (mode === 'hexes') return [{ label: { ro: 'aceleași înălțimi pe hexagoane: fiecare o fațetă luminată dinspre nord-vest după panta ei', en: 'the same heights as hexagons: each a facet lit from the north-west by its slope' }, color: '#e4ded0', kind: 'fill' as const }];
    if (mode === 'cs') return [{ label: { ro: 'scobituri și văi (concav)', en: 'hollows and valleys (concave)' }, color: '#2c7bb6', kind: 'fill' as const }, { label: { ro: 'creste și muchii (convex)', en: 'crests and ridges (convex)' }, color: '#c8402c', kind: 'fill' as const }, { label: { ro: 'mai inchis = mai abrupt (relief CS)', en: 'darker = steeper (CS relief)' }, color: '#595959', kind: 'fill' as const }];
    if (mode === 'svf') return [{ label: { ro: 'vede mult cer (creste, platouri)', en: 'sees much sky (crests, plateaus)' }, color: '#ffffff', kind: 'fill' as const }, { label: { ro: 'inchis (vai adanci, chei)', en: 'enclosed (deep valleys, gorges)' }, color: '#303030', kind: 'fill' as const }];
    if (mode === 'hachures') return [{ label: { ro: 'hasuri pe directia pantei, mai dese unde e abrupt (Imhof)', en: 'hachures down the slope, denser where steep (Imhof)' }, color: '#46321e', kind: 'line' as const }];
    if (mode === 'swiss') return [{ label: { ro: 'umbrire elvetiana: vai albastrui, inaltimi calde', en: 'Swiss shading: bluish valleys, warm heights' }, color: '#b8c8d0', kind: 'fill' as const }, { label: { ro: 'lumina din nord-vest', en: 'light from the north-west' }, color: '#f0e6c8', kind: 'fill' as const }];
    if (mode === 'geomorphons') return GEOMORPHONS.map((g) => ({ label: g.name, color: g.color, kind: 'fill' as const }));
    return [{ label: { ro: 'umbrirea reliefului (3D)', en: 'hillshade (3D terrain)' }, color: t.mode === 'dark' ? '#3a4356' : '#9aa3b5' }];
  },
  rows: () => [],
  listView: () => ({
    caption: { ro: 'Relieful nu are lista: terenul se descrie prin punctele de vedere (modulul Vederea).', en: 'Terrain has no list: the ground is described through the viewpoints (Sight module).' },
    columns: [{ key: 'label', label: { ro: '-', en: '-' } }],
    rows: [],
  }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: relieful in 3D, din date deschise de elevatie.` : `${p.name.en}: the terrain in 3D, from open elevation data.`),
};

export default relief;
