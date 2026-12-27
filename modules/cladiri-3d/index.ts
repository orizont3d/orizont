import type { Layer, OdModule } from '../../apps/viewer/src/core/module.ts';
import { NO_USE, USE_FAMILIES, useColorExpression } from '../../apps/viewer/src/core/building-use.ts';
import type { Theme } from '../../apps/viewer/src/core/types.ts';
import { NO_DATA, buildingRows, buildingStats, buildingsCredit, withLabels } from '../_shared/buildings.ts';
import { fxOf } from '../../apps/viewer/src/core/fx.ts';
import { heightHueLegend, heightHueStops } from '../../apps/viewer/src/core/height-hue.ts';
import { HEIGHT_STOPS as STOPS, INFERRED_GABLE_H, ROOF_SHAPES, UNKNOWN_H } from '../../apps/viewer/src/core/building-look.ts';

const DEFAULT_H = UNKNOWN_H; // unknown heights are drawn low and grey, never guessed into the colour scale

const monoColor = (t: Theme) => (fxOf(t).ink.enabled ? fxOf(t).ink.paper : fxOf(t).extrusion.color || t.palette.ramp[t.palette.ramp.length - 1]);
const unknownColor = (t: Theme) => (fxOf(t).ink.enabled ? fxOf(t).ink.paper : fxOf(t).extrusion.unknownColor || NO_DATA[t.mode]);
function buildingColor(t: Theme) {
  // Coloured by the recorded use, grey without one (no height ramp in this mode).
  if (fxOf(t).extrusion.mode === 'use') return useColorExpression();
  // Neutral greys, a little lighter with the height, no colour by type (the epochs' colours
  // stay the only colours on the map); unknown heights a shade darker. Light greys on a dark map, never white.
  if (fxOf(t).extrusion.mode === 'grey') {
    const [lo, hi, none] = t.mode === 'dark' ? ['#8a9099', '#c3c8cf', '#7a808a'] : ['#8c9198', '#c4c8cd', '#a3a7ad'];
    return ['case', ['==', ['get', 'h'], null], none, ['interpolate', ['linear'], ['get', 'h'], 3, lo, 60, hi]];
  }
  const known = fxOf(t).ink.enabled || fxOf(t).extrusion.mode === 'mono'
    ? monoColor(t)
    // The height as a turning hue (core/height-hue.ts); an unknown height stays in the unknown color below.
    : fxOf(t).extrusion.mode === 'hue' ? ['interpolate', ['linear'], ['get', 'h'], ...heightHueStops(fxOf(t).extrusion.hue)]
    : ['interpolate', ['linear'], ['get', 'h'], ...STOPS.flatMap((s, i) => [s, t.palette.ramp[i]])];
  // The glass on the tall buildings (illustrative), above the step's height.
  const glass = fxOf(t).extrusion.glass;
  const withGlass = glass?.fromH > 0 ? ['case', ['>=', ['coalesce', ['get', 'h'], 0], glass.fromH], glass.color, known] : known;
  const base = ['case', ['==', ['get', 'h'], null], unknownColor(t), withGlass];
  // Tagged colours: a facade's own building:colour where OSM has one.
  const tagged = fxOf(t).roofs.enabled && fxOf(t).roofs.tagColours ? ['coalesce', ['get', 'colour'], base] : base;
  // The buildings a viewpoint sees (the pipeline's 0/1 flag) in the theme's accent.
  const seen = fxOf(t).seen;
  return seen.enabled && seen.key ? ['case', ['==', ['coalesce', ['get', seen.key], 0], 1], t.palette.accent, tagged] : tagged;
}

// With the roofs on, the walls stop at the eave of a roof the roofs layer draws; the rest go to the top.
function wallTop(t: Theme) {
  if (!fxOf(t).roofs.enabled) return ['coalesce', ['get', 'h'], DEFAULT_H];
  // An inferred gable with no height of its own stands on INFERRED_GABLE_H (the rule's two storeys), its roof at
  // most half of it (core/building-look.ts drawnHeight / drawnRoofH, the roofs layer's own).
  const inferred = ['all', ['==', ['get', 'roof_src'], 'inferred'], ['match', ['get', 'roof'], [...ROOF_SHAPES], true, false]];
  const top = ['coalesce', ['get', 'h'], ['case', inferred, INFERRED_GABLE_H, DEFAULT_H]];
  return ['max', ['coalesce', ['get', 'base'], 0], ['-', top, ['match', ['get', 'roof'], [...ROOF_SHAPES], ['min', ['coalesce', ['get', 'roof_h'], 0], ['*', 0.5, top]], 0]]];
}

const cladiri3d: OdModule = {
  id: 'cladiri-3d',
  engine: 'p1-fabric',
  group: 'cladiri',
  title: { ro: 'Cladirile in 3D', en: 'Buildings in 3D' },
  question: { ro: 'Cât de înalt e orașul și unde?', en: 'How tall is the city, and where?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  limits: {
    ro: 'Multe clădiri nu au înălțimea în sursă (Overture / OSM): sunt desenate joase și gri, nu ghicite. Anul construcției lipsește aproape peste tot.',
    en: 'Many buildings have no height in the source (Overture / OSM): they are drawn low and gray, not guessed. The build year is missing almost everywhere.',
  },
  requires: ['buildings'],
  optional: ['building-parts'],
  subunit: { metric: 'h_median', label: { ro: 'inaltimea mediana', en: 'median height' }, unit: 'm' },
  credits: buildingsCredit,
  layers: (t) => {
    const ghost = fxOf(t).ghost;
    const roofs = fxOf(t).roofs;
    // A building mapped in parts is drawn by its parts (the pipeline flags it only when every part has a height).
    const byParts = roofs.enabled && roofs.parts;
    const keep = [...(ghost.enabled ? [['!=', ['get', 'h'], null]] : []), ...(byParts ? [['!=', ['get', 'parts'], 1]] : [])];
    // With fx.extrusion.fromZoom the buildings fade in by zoom (up close only), a paint expression.
    const from = fxOf(t).extrusion.fromZoom ?? 0;
    const byZoom = (v: number) => (from > 0 ? (['interpolate', ['linear'], ['zoom'], from - 0.6, 0, from, v] as never) : v);
    const opacity = byZoom(fxOf(t).ink.enabled ? 1 : fxOf(t).extrusion.opacity);
    // Slop-newyork item 11: with fx.extrusion.shader the volumes are drawn by the Three layer (three/volumes-layer.ts),
    // which reads this layer's filter and paint from the style; an invisible footprint layer keeps the click on a
    // building working.: the layer is added VISIBLE even then, and the volumes layer hides it
    // itself once its mesh for the view is built from loaded tiles (showExtrusions), so a cut never shows the city
    // flat for the few hundred ms before the volumes exist; the two are never drawn together.
    const shader = fxOf(t).extrusion.shader;
    const visibility = { layout: { visibility: 'visible' as 'none' | 'visible' } };
    const gradient = fxOf(t).ink.enabled ? false : fxOf(t).extrusion.verticalGradient;
    const main = {
      id: 'cladiri-3d',
      type: 'fill-extrusion',
      source: 'buildings',
      'source-layer': 'buildings',
      minzoom: 12,
      // With ghosts on, this layer keeps only the buildings whose height is known; the ghosts draw the rest. With the
      // parts on, the buildings drawn by their parts are left to the parts layer.
      ...(keep.length ? { filter: keep.length === 1 ? keep[0] : ['all', ...keep] } : {}),
      ...visibility,
      paint: {
        'fill-extrusion-height': wallTop(t) as never,
        // Ink (M6): every building paper-white, the tone and the edges come from the Three layer. Otherwise the theme's
        // fx.extrusion: one colour ('mono') or the height ramp; unknown heights in their own colour, never guessed.
        'fill-extrusion-color': buildingColor(t) as never,
        'fill-extrusion-opacity': opacity,
        'fill-extrusion-vertical-gradient': gradient,
      },
    } as Layer;
    // A contact shadow: a soft dark line on the footprints, under the extrusions, so the buildings sit on the ground
    // instead of floating on it.
    const ex = fxOf(t).extrusion;
    const contact = ex.contactShadow > 0 ? [{ id: 'cladiri-3d-contact', type: 'line', source: 'buildings', 'source-layer': 'buildings', minzoom: 14,
      paint: { 'line-color': t.mode === 'dark' ? '#000000' : '#3a3026', 'line-width': ex.contactWidth, 'line-blur': ex.contactWidth * 0.9, 'line-opacity': byZoom(ex.contactShadow) } } as Layer] : [];
    // The color as light: a soft line at the foot of each building with a known height, in
    // its height's color, under the extrusions (fx.extrusion.hue.glow; the unknown heights get none).
    const hue = ex.hue;
    const glow = ex.mode === 'hue' && hue.glow > 0 && !fxOf(t).ink.enabled ? [{ id: 'cladiri-3d-glow', type: 'line', source: 'buildings', 'source-layer': 'buildings', minzoom: 13, filter: ['!=', ['get', 'h'], null],
      layout: { 'line-join': 'round' }, paint: { 'line-color': ['interpolate', ['linear'], ['get', 'h'], ...heightHueStops(hue)], 'line-width': ['interpolate', ['linear'], ['zoom'], 13, hue.glowWidth * 0.3, 16, hue.glowWidth, 18, hue.glowWidth * 1.8], 'line-blur': ['interpolate', ['linear'], ['zoom'], 13, hue.glowWidth * 0.3, 16, hue.glowWidth, 18, hue.glowWidth * 1.8], 'line-opacity': byZoom(Math.min(1, hue.glow)) } } as Layer] : [];
    const pick = shader ? [{ id: 'cladiri-3d-pick', type: 'fill', source: 'buildings', 'source-layer': 'buildings', minzoom: 12,
      ...(keep.length ? { filter: keep.length === 1 ? keep[0] : ['all', ...keep] } : {}), paint: { 'fill-opacity': 0 } } as Layer] : [];
    const parts = byParts ? [{ id: 'cladiri-3d-parts', type: 'fill-extrusion', source: 'building-parts', 'source-layer': 'parts', minzoom: 12, ...visibility,
      paint: { 'fill-extrusion-height': wallTop(t) as never, 'fill-extrusion-base': ['coalesce', ['get', 'base'], 0], 'fill-extrusion-color': buildingColor(t) as never,
        'fill-extrusion-opacity': opacity, 'fill-extrusion-vertical-gradient': gradient } } as Layer] : [];
    if (!ghost.enabled) return [...contact, ...glow, main, ...pick, ...parts];
    // Ghosts: a building we know is there but not how tall, as a see-through volume of a nominal height and a
    // dashed footprint: present, honest about the gap, not a guess dressed as data.
    const colour = ghost.color || unknownColor(t);
    return [...contact, ...glow, main, ...pick, ...parts,
      { id: 'cladiri-3d-ghost', type: 'fill-extrusion', source: 'buildings', 'source-layer': 'buildings', minzoom: 13, filter: ['==', ['get', 'h'], null],
        paint: { 'fill-extrusion-height': ghost.height, 'fill-extrusion-color': colour, 'fill-extrusion-opacity': byZoom(ghost.wallOpacity), 'fill-extrusion-vertical-gradient': false } } as Layer,
      { id: 'cladiri-3d-ghost-edge', type: 'line', source: 'buildings', 'source-layer': 'buildings', minzoom: 14, filter: ['==', ['get', 'h'], null],
        paint: { 'line-color': colour, 'line-opacity': byZoom(ghost.edgeOpacity), 'line-width': 1, 'line-dasharray': [2, 2] } } as Layer,
    ];
  },
  legend: (t) => fxOf(t).extrusion.mode === 'use' ? [
    ...(Object.values(USE_FAMILIES)).map((f) => ({ label: f.label, color: f.color, kind: 'fill' as const })),
    { label: { ro: 'fără folosință înregistrată', en: 'no recorded use' }, color: NO_USE, kind: 'fill' as const },
  ] : [
    ...(fxOf(t).ink.enabled || fxOf(t).extrusion.mode === 'mono'
      ? [{ label: { ro: 'clădire (înălțime cunoscută)', en: 'building (known height)' }, color: monoColor(t), kind: 'fill' as const }]
      : fxOf(t).extrusion.mode === 'hue' ? heightHueLegend(fxOf(t).extrusion.hue, 4).map((k) => ({ label: { ro: `${k.h} m`, en: `${k.h} m` }, color: k.color, kind: 'fill' as const }))
      : STOPS.map((s, i) => ({ label: { ro: `${s}+ m`, en: `${s}+ m` }, color: t.palette.ramp[i], kind: 'fill' as const }))),
    fxOf(t).ghost.enabled
      ? { label: { ro: 'înălțime necunoscută: fantomă de înălțime nominală, contur punctat', en: 'unknown height: a ghost of nominal height, dashed footprint' }, color: fxOf(t).ghost.color || unknownColor(t), kind: 'dashed' as const }
      : { label: { ro: 'inaltime necunoscuta', en: 'unknown height' }, color: unknownColor(t), kind: 'fill' as const },
    // The landmarks' maquettes say they are maquettes, with estimated proportions.
    ...(fxOf(t).maquettes.enabled ? [{ label: { ro: 'reper ca macheta simplificata (proportii estimate, surse in date)', en: 'landmark as a simplified maquette (estimated proportions, sources in the data)' }, color: monoColor(t), kind: 'fill' as const }] : []),
  ],
  rows: buildingRows,
  listView: (rows, lang) => ({
    caption: { ro: 'Cele mai înalte 50 de clădiri din zona vizibilă', en: 'The 50 tallest buildings in view' },
    columns: [
      { key: 'label', label: { ro: 'Cladire', en: 'Building' } },
      { key: 'h', label: { ro: 'Inaltime', en: 'Height' }, format: 'm' },
      { key: 'year', label: { ro: 'An', en: 'Year' }, format: 'year' },
    ],
    rows: withLabels(rows.filter((r) => r.h !== null).sort((a, b) => Number(b.h) - Number(a.h)).slice(0, 50), lang),
  }),
  stats: buildingStats,
  distribution: (rows, t, lang) => {
    const cls = [[0, 12], [12, 30], [30, 80], [80, Infinity]];
    const out = cls.map(([a, b], i) => ({ label: b === Infinity ? `>${a} m` : `${a}-${b} m`, value: rows.filter((r) => typeof r.h === 'number' && r.h >= a && r.h < b).length, color: t.palette.ramp[Math.min(i, t.palette.ramp.length - 1)] }));
    out.push({ label: lang === 'ro' ? 'necunoscut' : 'unknown', value: rows.filter((r) => typeof r.h !== 'number').length, color: NO_DATA[t.mode] });
    return out.filter((d) => d.value > 0);
  },
  gradient: (t) => ({ colors: t.palette.ramp, ticks: ['0', '12', '30', '80'], unit: 'm' }),
  story: (s, p, lang) => {
    const [n, med, max, known] = s.map((x) => x.value);
    return lang === 'ro'
      ? `${p.name.ro}: ${n} clădiri în zona vizibilă, înălțimea mediană ${med ?? '-'} m, cea mai înaltă ${max ?? '-'} m. ${known}% au înălțimea cunoscută.`
      : `${p.name.en}: ${n} buildings in view, median height ${med ?? '-'} m, tallest ${max ?? '-'} m. ${known}% have a known height.`;
  },
};

export default cladiri3d;
