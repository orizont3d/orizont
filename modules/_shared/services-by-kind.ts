// Shared by the three dedicated service maps: health, schools and culture, each its own layer from the services source
// (pipeline/sources/service_areas.py), points coloured by kind (Okabe-Ito, safe for colour-blind eyes), names at
// street zoom, one row per place, and per neighbourhood the count, the residents per one (estimated) and the median
// walk to the nearest one, as a ranking and as a full table (unitTable).
import { fxOf } from '../../apps/viewer/src/core/fx.ts';
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';
import type { EngineId } from '../../apps/viewer/src/core/engine.ts';

export interface ServiceCategory {
  id: string;
  engine: EngineId;
  /** The category key in the source and in subunits-stats.json (`<cat>_n`, `<cat>_per`, `<cat>_walk_min`). */
  cat: 'health' | 'schools' | 'culture';
  title: Record<Lang, string>;
  question: Record<Lang, string>;
  /** One word for the story and the table: "health places", "schools". */
  noun: Record<Lang, string>;
  kinds: { key: string; label: Record<Lang, string>; color: string }[];
  limits: Record<Lang, string>;
}

const estimate = {
  ro: ['Nu include pantele, programul si capacitatea (o scoala mare si un cabinet mic conteaza la fel).', 'Locurile sunt cele cartate in OpenStreetMap; locuitorii pe cartier sunt estimati din celulele de 100 m GHSL 2025, nu din recensamant (in Cluj estimarea iese peste recensamantul din 2021), iar cartierele sunt aproximative.', 'Mersul pana la cel mai apropiat e mediana pe locuitori, la 4,5 km/h pe reteaua OSM: o estimare, nu o harta oficiala.'],
  en: ['It leaves out slopes, opening hours and capacity (a big school and a small practice count the same).', 'The places are those mapped in OpenStreetMap; the residents per neighborhood are estimated from GHSL 2025 100 m cells, not from a census (in Cluj the estimate is above the 2021 census), and the neighborhoods are approximate.', 'The walk to the nearest one is the median over the residents, at 4.5 km/h on the OSM network: an estimate, not an official map.'],
} as Record<Lang, [string, string, string]>;

export function serviceModule(c: ServiceCategory): OdModule {
  const color = ['match', ['get', 'kind'], ...c.kinds.flatMap((k) => [k.key, k.color]), '#8a8f98'];
  const kindLabel = (key: unknown, lang: Lang) => c.kinds.find((k) => k.key === key)?.label[lang] ?? String(key ?? '');
  const filter = ['==', ['get', 'cat'], c.cat];
  return {
    id: c.id,
    engine: c.engine,
    title: c.title,
    question: c.question,
    appliesTo: ['oras'],
    requires: ['services'],
    credits: () => ['osm', 'ghsl-pop'],
    certainty: 'likely',
    simulation: estimate,
    limits: c.limits,
    subunit: { metric: `${c.cat}_walk_min`, label: { ro: `minute pe jos pana la cel mai apropiat (cele mai departe intai)`, en: 'minutes on foot to the nearest one (the farthest first)' }, unit: 'min' },
    unitTable: {
      caption: { ro: `${c.noun.ro} pe cartiere`, en: `${c.noun.en} by neighborhood` },
      columns: [
        { metric: `${c.cat}_n`, label: { ro: 'Cate sunt', en: 'How many' } },
        { metric: 'residents_est', label: { ro: 'Locuitori (estimat)', en: 'Residents (estimated)' } },
        { metric: `${c.cat}_per`, label: { ro: 'Locuitori la una', en: 'Residents per one' } },
        { metric: `${c.cat}_walk_min`, label: { ro: 'Minute pe jos (mediana)', en: 'Minutes on foot (median)' } },
      ],
    },
    layers: (t) => [
      // Each place's zone, the area nearer to it than to any other of its kind (straight line), as fine lines.
      { id: `${c.id}-zone`, type: 'line', source: 'services', filter: ['==', ['get', 'cat'], `${c.cat}_zone`] as never,
        paint: { 'line-color': t.ui?.['text-primary'] ?? t.palette.ink, 'line-width': 0.8, 'line-opacity': fxOf(t).serviceZones.enabled ? 0.35 : 0 } }, // off by opacity, never the layout's visibility (the fly-out restores that one)
      { id: c.id, type: 'circle', source: 'services', filter: filter as never,
        paint: { 'circle-color': color as never, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3, 17, 8] as never, // A light theme rims the points in ink: the pale kinds keep 3:1 against a light ground (WCAG 1.4.11).
        'circle-stroke-color': t.mode === 'dark' ? t.palette.bg : (t.ui?.['text-primary'] ?? t.palette.ink), 'circle-stroke-width': 1.2 } },
      { id: `${c.id}-nume`, type: 'symbol', source: 'services', minzoom: 15, filter: ['all', filter, ['has', 'name']] as never,
        layout: { 'text-field': ['get', 'name'] as never, 'text-font': t.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true },
        paint: { 'text-color': t.ui?.['text-primary'] ?? t.palette.ink, 'text-halo-color': t.palette.bg, 'text-halo-width': 1.4 } },
    ],
    legend: (t): LegendItem[] => [
      ...c.kinds.map((k) => ({ label: k.label, color: k.color, kind: 'point' as const })),
      ...(fxOf(t).serviceZones.enabled ? [{ label: { ro: 'zona cea mai apropiata de fiecare (in linie dreapta)', en: 'the zone nearest each one (straight line)' }, color: t.ui?.['text-primary'] ?? t.palette.ink, kind: 'line' as const }] : []),
    ],
    rows: (features) => {
      const byId = new Map<string, Row>();
      for (const f of features) {
        if (f.layer.id !== `od:${c.id}`) continue;
        const p = f.properties as Record<string, string | number | null>;
        if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), name: p.name ?? null, kind: p.kind ?? null });
      }
      return [...byId.values()];
    },
    listView: (rows, lang) => ({
      caption: { ro: `${c.noun.ro} din zona vizibila`, en: `${c.noun.en} in view` },
      columns: [{ key: 'name', label: { ro: 'Nume', en: 'Name' } }, { key: 'kindLabel', label: { ro: 'Tip', en: 'Kind' } }],
      rows: rows.map((r) => ({ ...r, name: r.name ?? (lang === 'ro' ? '(fara nume in OSM)' : '(no name in OSM)'), kindLabel: kindLabel(r.kind, lang) }))
        .sort((a, b) => String(a.kindLabel).localeCompare(String(b.kindLabel)) || String(a.name).localeCompare(String(b.name))),
    }),
    stats: (rows): Stat[] => [
      { label: { ro: `${c.noun.ro} in zona vizibila`, en: `${c.noun.en} in view` }, value: rows.length },
      ...c.kinds.map((k) => ({ label: k.label, value: rows.filter((r) => r.kind === k.key).length })),
    ],
    distribution: (rows, _t, lang) => c.kinds.map((k) => ({ label: k.label[lang], value: rows.filter((r) => r.kind === k.key).length, color: k.color })).filter((d) => d.value > 0),
    story: (s, p, lang) => {
      const parts = s.slice(1).filter((x) => Number(x.value) > 0).map((x) => `${x.value} ${x.label[lang].toLowerCase()}`).join(', ');
      return lang === 'ro'
        ? `${p.name.ro}: ${s[0].value} ${c.noun.ro.toLowerCase()} in zona vizibila${parts ? ` (${parts})` : ''}. Pe cartiere: cate sunt, locuitori la una si minutele pe jos pana la cel mai apropiat.`
        : `${p.name.en}: ${s[0].value} ${c.noun.en.toLowerCase()} in view${parts ? ` (${parts})` : ''}. By neighbourhood: how many, residents per one and the minutes on foot to the nearest one.`;
    },
  };
}
