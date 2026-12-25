// The pair, on the map, of the money chart. The objects of the budget code 67.05.03 that OpenStreetMap has mapped
// (parks, public gardens, sports and leisure grounds, pipeline/sources/green_uat.py) in two UATs, in the kit's two
// park greens (dark: Cluj-Napoca, light: Florești), with the two UATs' boundaries drawn the same way and named. It
// shows what is MAPPED and where; a budget line has no place, and OSM is not complete.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { KIT_GREEN, KIT_GREEN_LIGHT, KIT_GREEN_LIGHT_DARK, KIT_RAMP } from '../../apps/viewer/src/core/kit-colors.ts';

// The mapped green areas in ONE neutral green for both UATs (the money did not go to these parks: "Mapped, not spent"); the bars' two
// colors only on the UATs' boundaries.
const NEUTRAL = KIT_RAMP[2], NEUTRAL_EDGE = '#5f8f55';

const a: OdModule & { uats: string[] } = {
  id: 'spatii-verzi-uat',
  engine: 'g3-terrain',
  /** The UATs whose boundary this module draws and names (a step that names one in a cue needs a module that has it: tested). */
  uats: ['cluj-napoca', 'floresti'],
  title: { ro: 'Spații verzi și sportive cartate, pe UAT', en: 'Mapped green and sports areas, by UAT' },
  question: { ro: 'Ce spații verzi și sportive sunt cartate în cele două UAT?', en: 'What green and sports areas are mapped in the two UATs?' },
  appliesTo: ['oras'],
  requires: ['green', 'green-boundaries'],   // BOTH sources: a layer on a source the module does not require is never added
  credits: () => ['osm'],
  certainty: 'likely',
  limits: {
    ro: 'Ce e cartat in OpenStreetMap (parcuri, gradini publice, terenuri de sport si de agrement), nu unde s-au cheltuit banii: o linie bugetara nu are loc, iar OSM nu e complet.',
    en: 'What is mapped in OpenStreetMap (parks, public gardens, sports and leisure grounds), not where the money was spent: a budget line has no place, and OSM is not complete.',
  },
  layers: () => [
    { id: 'spatii-verzi-fill', type: 'fill', source: 'green', paint: { 'fill-color': NEUTRAL, 'fill-opacity': 0.8 } },
    { id: 'spatii-verzi-contur', type: 'line', source: 'green', paint: { 'line-color': NEUTRAL_EDGE, 'line-width': 0.8 } },
    // the boundaries in the bars' colors. ("doua verzi aproape identice"; CIEDE2000 4.1 between Cluj-Napoca's line and Florești's dark
    // edge): Cluj-Napoca a SOLID dark green line; Florești a light line, dashed over its dark edge, so it reads striped (the hatched bars), by pattern as well as lightness
    { id: 'spatii-verzi-limita', type: 'line', source: 'green-boundaries', filter: ['==', ['get', 'uat'], 'cluj-napoca'] as never, paint: { 'line-color': KIT_GREEN, 'line-width': 4 } },
    { id: 'spatii-verzi-limita-margine', type: 'line', source: 'green-boundaries', filter: ['==', ['get', 'uat'], 'floresti'] as never, paint: { 'line-color': KIT_GREEN_LIGHT_DARK, 'line-width': 6 } },
    { id: 'spatii-verzi-limita-floresti', type: 'line', source: 'green-boundaries', filter: ['==', ['get', 'uat'], 'floresti'] as never, paint: { 'line-color': KIT_GREEN_LIGHT, 'line-width': 3.5, 'line-dasharray': [1.6, 1] } },
  ],
  legend: (): LegendItem[] => [
    { label: { ro: 'Spații verzi și sportive cartate (OSM)', en: 'Mapped green and sports areas (OSM)' }, color: NEUTRAL, kind: 'fill' },
    { label: { ro: 'Limita Cluj-Napoca', en: 'Cluj-Napoca boundary' }, color: KIT_GREEN, kind: 'line' },
    { label: { ro: 'Limita Florești', en: 'Florești boundary' }, color: KIT_GREEN_LIGHT, kind: 'cased', edge: KIT_GREEN_LIGHT_DARK },
  ],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Spatii verzi cartate', en: 'Mapped green areas' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: spațiile verzi și sportive cartate în OpenStreetMap, pe UAT.` : `${p.name.en}: the green and sports areas mapped in OpenStreetMap, by UAT.`),
};

export default a;
