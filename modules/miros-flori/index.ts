// ONLY the flowering trees a person recorded (GBIF, `how`: observed). The module `miros` draws every family (the
// illustrative linden, the bakeries, the historic brewery, the landfills); on one step about the spring flowers those
// were in no legend and half the pink dots were not observations. One step, one subject. The rings around the dots are
// drawn by map/smell-rings.ts under the same restriction: a model, not a measurement.
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { PROFILE } from '../../apps/viewer/src/core/profile.ts';
import miros from '../miros/index.ts';

const FILL = '#CC79A7';
const profileFilter = PROFILE === 'commercial' ? ['!=', ['get', 'tier'], 'B'] : ['!=', ['coalesce', ['get', 'profile'], ''], 'commercial'];

const mirosFlori: OdModule = {
  ...miros,
  id: 'miros-flori',
  engine: 'g4-environment',
  title: { ro: 'Pomii în floare notați de oameni', en: 'Trees in bloom, recorded by people' },
  question: { ro: 'Unde au văzut oamenii pomi în floare, și ce nu știm despre mirosul lor?', en: 'Where did people see trees in bloom, and what do we not know about their smell?' },
  layers: (t) => {
    const line = ((t.layers ?? {}) as { data?: Record<string, { line?: string }> }).data?.flowers?.line ?? (t.mode === 'dark' ? t.palette.bg : (t.ui?.['text-primary'] ?? t.palette.ink));
    return [
      { id: 'miros-flori', type: 'circle', source: 'smells', filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'family'], 'flowers'], ['==', ['get', 'how'], 'observed'], profileFilter] as never,
        paint: {
          'circle-color': FILL,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['+', 1.5, ['*', 0.6, ['get', 'intensity']]], 16, ['+', 3, ['*', 1.4, ['get', 'intensity']]]] as never,
          'circle-stroke-color': line, 'circle-stroke-width': 1.4,
        } },
    ];
  },
  legend: (): LegendItem[] => [
    { label: { ro: 'pom în floare, notat de un om (GBIF); mirosul nu e măsurat', en: 'tree in bloom, recorded by a person (GBIF); its smell is not measured' }, color: FILL, kind: 'point' },
    { label: { ro: 'inele, desenate: până unde ar putea ajunge mirosul (un model, nu o măsurătoare)', en: 'rings, drawn: how far the smell might reach (a model, not a measurement)' }, color: FILL, kind: 'line', custom: true },
  ],
  rows: (features) => miros.rows(features.filter((f) => f.layer.id === 'od:miros-flori').map((f) => ({ ...f, layer: { ...f.layer, id: 'od:miros' } }) as never)),
};

export default mirosFlori;
