// The place's other names from OpenStreetMap: the old name (old_name) where a mapper knew it, else the Hungarian
// (name:hu) and German (name:de) ones, under today's name. A street's Hungarian name in OSM is often a translation
// in use today, not a historic one: the layer says so. Pipeline: pipeline/sources/names_osm.py.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const other = ['coalesce', ['get', 'old'], ['get', 'hu'], ['get', 'de'], ''];

const nume: OdModule = {
  id: 'nume',
  engine: 'g1-data',
  title: { ro: 'Celelalte nume ale orașului', en: 'The city\'s other names' },
  question: { ro: 'Cum se mai numesc străzile și locurile?', en: 'What else are the streets and places called?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['names'],
  credits: () => ['osm'],
  limits: {
    ro: 'Doar ce au scris cartografii în OpenStreetMap: numele vechi (old_name) acolo unde le știau, apoi cel maghiar și cel german. Numele maghiar al unei străzi e adesea traducerea folosită azi, nu un nume istoric.',
    en: 'Only what mappers wrote in OpenStreetMap: the old name (old_name) where they knew it, then the Hungarian and the German one. A street\'s Hungarian name is often today\'s translation, not a historic name.',
  },
  layers: (t) => [
    { id: 'nume-strazi', type: 'symbol', source: 'names', minzoom: 14, filter: ['==', ['get', 'kind'], 'street'],
      layout: { 'symbol-placement': 'line', 'text-field': ['format', ['get', 'name'], {}, '\n', {}, other, { 'font-scale': 0.85 }] as never, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'symbol-spacing': 420 },
      paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
    { id: 'nume-locuri', type: 'symbol', source: 'names', minzoom: 13, filter: ['!=', ['get', 'kind'], 'street'],
      layout: { 'text-field': ['format', ['get', 'name'], {}, '\n', {}, other, { 'font-scale': 0.85 }] as never, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-max-width': 14, 'text-optional': true },
      paint: { 'text-color': t.ui?.['accent-secondary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
  ],
  legend: (t) => [{ label: { ro: 'numele de azi, sub el numele vechi sau bilingv', en: 'today\'s name, under it the old or bilingual one' }, color: t.palette.ink, kind: 'point' as const }],
  rows: (features) => {
    const by = new Map<string, Row>();
    for (const f of features) {
      if (!f.layer.id.startsWith('od:nume')) continue;
      const p = f.properties as Record<string, string | null>;
      by.set(String(p.name), { id: String(p.name), name: p.name ?? null, old: p.old ?? null, hu: p.hu ?? null, de: p.de ?? null });
    }
    return [...by.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Numele din zona vizibilă', en: 'The names in view' },
    columns: [
      { key: 'name', label: { ro: 'Azi', en: 'Today' } }, { key: 'old', label: { ro: 'Vechi', en: 'Old' } },
      { key: 'hu', label: { ro: 'Maghiară', en: 'Hungarian' } }, { key: 'de', label: { ro: 'Germană', en: 'German' } },
    ],
    rows: [...rows].sort((a, b) => String(a.name).localeCompare(String(b.name))),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Nume în zona vizibilă', en: 'Names in view' }, value: rows.length },
    { label: { ro: 'Cu nume vechi', en: 'With an old name' }, value: rows.filter((r) => r.old).length },
  ],
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}, în zona vizibilă: ${s[0].value} locuri cu un alt nume în OSM, ${s[1].value} cu un nume vechi.`
    : `${p.name.en}, in view: ${s[0].value} places with another name in OSM, ${s[1].value} with an old name.`,
};

export default nume;
