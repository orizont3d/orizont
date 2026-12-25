import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';
import type { EngineId } from '../../apps/viewer/src/core/engine.ts';
import type { Profile } from '../../apps/viewer/src/core/profile.ts';
import { KIT_RAMP, RAMP_STOPS } from '../../apps/viewer/src/core/kit-colors.ts';
import { ELEVATE_EPS, FLAT_EXTRA, HEX_M_PER_SPECIES } from '../../apps/viewer/src/core/kit-layers.ts';
import { flatHexPaint, hexTreesLook } from '../../apps/viewer/src/core/hex-trees.ts';

const GROUPS: Record<string, { ro: string; en: string; color: string }> = {
  birds: { ro: 'Pasari', en: 'Birds', color: '#0072b2' },
  insects: { ro: 'Insecte', en: 'Insects', color: '#e69f00' },
  plants: { ro: 'Plante', en: 'Plants', color: '#009e73' },
  fungi: { ro: 'Ciuperci', en: 'Fungi', color: '#cc79a7' },
  vertebrates: { ro: 'Mamifere, amfibieni, reptile', en: 'Mammals, amphibians, reptiles', color: '#d55e00' },
  other: { ro: 'Alte vietuitoare (paianjeni, melci...)', en: 'Other life (spiders, snails...)', color: '#56b4e9' },
  mixed: { ro: 'Amestec, niciun grup peste media orasului', en: 'Mixed, no group above the city mean', color: '#b9b9b9' },
  few: { ro: 'Prea putine observatii (sub 10)', en: 'Too few observations (under 10)', color: '#5b5f63' },
};
const groupLabel = (g: unknown, lang: Lang) => GROUPS[String(g)]?.[lang] ?? String(g ?? '');

/** The ramp's stops
 *  (species per hexagon: the open profile has 2 to 195, median 21), light to dark, in the kit's greens; the hexagons with under
 *  10 observations stay a pale grey. Height says the same thing again (taller = more species). */
export const GREEN_RAMP: [number, string][] = [[RAMP_STOPS[0], KIT_RAMP[0]], [RAMP_STOPS[1], KIT_RAMP[1]], [RAMP_STOPS[2], KIT_RAMP[2]], [RAMP_STOPS[3], KIT_RAMP[3]]];
export const FEW_GREY = '#e6e8ea';   // under 10 observations: very discreet, the green dominates

export function speciesModule(o: { id: string; engine: EngineId; source: 'species-hex' | 'species-hex-a'; credits: string[]; profiles: Profile[]; note: Record<Lang, string>; title?: Record<Lang, string>; ramp?: boolean }): OdModule {
  // The eBird rings come from the all-licences download (part of it CC BY-NC): the open-licence module draws none.
  const rings = o.source === 'species-hex';
  const groupColour = ['match', ['get', 'group'], ...Object.entries(GROUPS).flatMap(([k, v]) => [k, v.color]), '#b9b9b9'];
  // The ramp on the species for every hexagon, no grey class (a hexagon with few observations is flat and pale by its own count)
  const rampColour = ['interpolate', ['linear'], ['coalesce', ['get', 'species'], 0], ...GREEN_RAMP.flat()];
  const colour = o.ramp ? rampColour : groupColour;
  // The share brought by people: none a pale grey, a third or more the full vermilion; too few observations stay dark grey.
  const alienColour = ['case', ['==', ['get', 'group'], 'few'], GROUPS.few.color,
    ['interpolate', ['linear'], ['/', ['coalesce', ['get', 'alien_n'], 0], ['max', 1, ['coalesce', ['get', 'n'], 1]]], 0, '#e4e1da', 0.1, '#f0b07a', 0.33, '#d55e00']];
  return {
    id: o.id,
    engine: o.engine,
    group: 'viata',
    profiles: o.profiles,
    title: o.title ?? { ro: 'Cine mai traieste in oras', en: 'Who else lives in the city' },
    question: { ro: 'Ce vietuitoare au observat oamenii, si unde?', en: 'What living things have people observed, and where?' },
    appliesTo: ['oras'],
    requires: [o.source],
    optional: rings ? ['species-ebird'] : [],
    credits: () => o.credits,
    certainty: 'likely',
    // The second view, the share of each hexagon's observations that are of species brought by people.
    variants: [
      { id: 'grupuri', label: { ro: 'Grupurile', en: 'The groups' } },
      { id: 'aduse', label: { ro: 'Specii aduse de om', en: 'Species brought by people' } },
    ],
    notice: {
      ro: `Observatiile arata unde s-a uitat cineva, nu unde traiesc speciile: parcurile si traseele populare au multe, cartierele fara observatori putine. Hexagoanele cu sub 10 observatii sunt gri ("prea putine"), nu zero. ${rings ? 'eBird numara pasarile in cateva puncte fixe (inelele albe). ' : ''}${o.note.ro}`,
      en: `Observations show where someone looked, not where the species live: popular parks and trails have many, neighborhoods without observers few. Hexagons with under 10 observations are gray ("too few"), not zero. ${rings ? 'eBird counts birds at a few fixed points (the white rings). ' : ''}${o.note.en}`,
    },
    limits: {
      ro: 'Observatii umane 2015-2026 din GBIF (iNaturalist research grade, eBird, Observation.org si altele), incertitudine sub 1 km; fara identificarile automate Pl@ntNet. Coordonatele speciilor sensibile, ascunse de observatori, nu intra. "Adusa de om" = specia apare in seturile romanesti de specii alogene publicate in GBIF.',
      en: 'Human observations 2015-2026 in GBIF (iNaturalist research grade, eBird, Observation.org and others), uncertainty under 1 km; no Pl@ntNet automatic identifications. Sensitive species whose coordinates observers hid are left out. "Brought by people" = the species appears in the Romanian alien-species datasets published in GBIF.',
    },
    layers: (t, variant) => [
      { id: o.id, type: 'fill-extrusion', source: o.source,
        // Fx.hexTrees on, the hexagons are low, flat and one color under the trees (core/hex-trees.ts)
        paint: hexTreesLook(t.fx).enabled ? flatHexPaint(hexTreesLook(t.fx).hexColor) as never : {
          'fill-extrusion-color': (variant === 'aduse' ? alienColour : colour) as never,
          // on a base raised ELEVATE_EPS over the base map; a flat hexagon (under 10 observations) FLAT_EXTRA thick over it: no layer fights another
          'fill-extrusion-base': ELEVATE_EPS as never,
          'fill-extrusion-height': ['case', ['==', ['get', 'group'], 'few'], ELEVATE_EPS + FLAT_EXTRA, ['+', ELEVATE_EPS, ['max', FLAT_EXTRA, ['*', HEX_M_PER_SPECIES, ['coalesce', ['get', 'species'], 0]]]]] as never,
          // opacity 1: MapLibre draws a translucent extrusion in two passes (depth only, then colour through the stencil), which tears and stripes overlapping prisms as the camera turns; the colours are lighter instead
          'fill-extrusion-opacity': 1,
          // the colour seen is the colour of the legend: no darkening toward the foot (the lights of the scene still shade the top, the legend's swatches are the layer's own colours)
          'fill-extrusion-vertical-gradient': false,
        } },
      ...(rings ? [{ id: `${o.id}-ebird`, type: 'circle' as const, source: 'species-ebird', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3, 15, 7] as never, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': t.mode === 'dark' ? '#ffffff' : (t.ui?.['text-primary'] ?? t.palette.ink), 'circle-stroke-width': 1.5 } }] : []),
    ],
    legend: (_t, variant): LegendItem[] => o.ramp ? [
      ...GREEN_RAMP.map(([v, c], i) => ({ label: { ro: i === 0 ? `pana la ${v} specii` : i === GREEN_RAMP.length - 1 ? `${v} sau mai multe specii` : `in jur de ${v} specii`, en: i === 0 ? `up to ${v} species` : i === GREEN_RAMP.length - 1 ? `${v} species or more` : `around ${v} species` }, color: c, kind: 'fill' as const })),
    ] : variant === 'aduse' ? [
      { label: { ro: 'nicio observatie din specii aduse de om', en: 'no observation of species brought by people' }, color: '#e4e1da', kind: 'fill' as const },
      { label: { ro: '10% din observatii', en: '10% of the observations' }, color: '#f0b07a', kind: 'fill' as const },
      { label: { ro: 'o treime sau mai mult', en: 'a third or more' }, color: '#d55e00', kind: 'fill' as const },
      { label: { ro: GROUPS.few.ro, en: GROUPS.few.en }, color: GROUPS.few.color, kind: 'fill' as const },
    ] : [
      ...Object.values(GROUPS).map((g) => ({ label: { ro: g.ro, en: g.en }, color: g.color, kind: 'fill' as const })),
      // The classification said: a group colours a hexagon when its share there is at least 1.2 times the city's.
      { label: { ro: 'culoarea: grupul de cel putin 1,2 ori mai prezent decat in tot orasul (coeficient de localizare)', en: 'color: the group at least 1.2 times as present as in the whole city (location quotient)' }, color: '#b9b9b9', kind: 'fill' as const },
      { label: { ro: 'inaltimea: speciile distincte, 1 = 6 m', en: 'height: distinct species, 1 = 6 m' }, color: '#b9b9b9', kind: 'fill' as const },
      ...(rings ? [{ label: { ro: 'inel alb: loc unde eBird numara pasari', en: 'white ring: a place where eBird counts birds' }, color: '#ffffff', kind: 'point' as const }] : []),
    ],
    rows: (features) => {
      const by = new Map<string, Row>();
      for (const f of features) {
        if (f.layer.id !== `od:${o.id}`) continue;
        const p = f.properties as Record<string, string | number | null>;
        if (!by.has(String(p.id))) by.set(String(p.id), { id: String(p.id), n: p.n ?? null, species: p.species ?? null, observers: p.observers ?? null, group: p.group ?? null, top: p.top ?? null, alien_n: p.alien_n ?? null, years: p.years ?? null });
      }
      return [...by.values()];
    },
    listView: (rows, lang) => ({
      caption: { ro: 'Hexagoanele din zona vizibila (~0,74 km2)', en: 'The hexagons in view (~0.74 km2)' },
      columns: [
        { key: 'groupLabel', label: { ro: 'Grupul peste media orasului', en: 'Group above the city mean' } },
        { key: 'species', label: { ro: 'Specii distincte', en: 'Distinct species' }, format: 'number' },
        { key: 'n', label: { ro: 'Observatii', en: 'Observations' }, format: 'number' },
        { key: 'observers', label: { ro: 'Observatori', en: 'Observers' }, format: 'number' },
        { key: 'alien_n', label: { ro: 'Din specii aduse de om', en: 'Of species brought by people' }, format: 'number' },
        { key: 'top', label: { ro: 'Cele mai observate 5', en: 'Five most observed' } },
        { key: 'years', label: { ro: 'Ani', en: 'Years' } },
      ],
      rows: rows.map<Row>((r) => ({ ...r, groupLabel: groupLabel(r.group, lang) })).sort((a, b) => Number(b.species ?? -1) - Number(a.species ?? -1)),
    }),
    stats: (rows): Stat[] => {
      const ok = rows.filter((r) => r.species !== null);
      const n = rows.reduce((a, r) => a + Number(r.n ?? 0), 0), alien = ok.reduce((a, r) => a + Number(r.alien_n ?? 0), 0);
      return [
        { label: { ro: 'Hexagoane cu destule observatii', en: 'Hexagons with enough observations' }, value: ok.length },
        { label: { ro: 'Observatii in zona vizibila', en: 'Observations in view' }, value: n },
        { label: { ro: 'Cele mai multe specii intr-un hexagon', en: 'Most species in one hexagon' }, value: ok.length ? Math.max(...ok.map((r) => Number(r.species))) : null },
        { label: { ro: 'Observatii de specii aduse de om', en: 'Observations of species brought by people' }, value: n ? Math.round((100 * alien) / n) : null, unit: '%' },
      ];
    },
    distribution: (rows, _t, lang) => Object.keys(GROUPS).map((k) => ({ label: GROUPS[k][lang], value: rows.filter((r) => r.group === k).length, color: GROUPS[k].color })).filter((d) => d.value > 0),
    story: (s, p, lang) => lang === 'ro'
      ? `${p.name.ro}: ${s[1].value} de observatii in zona vizibila, pana la ${s[2].value ?? '-'} de specii intr-un hexagon; ${s[3].value ?? '-'}% sunt specii aduse de om. Unde s-a uitat cineva, nu tot ce traieste aici.`
      : `${p.name.en}: ${s[1].value} observations in view, up to ${s[2].value ?? '-'} species in one hexagon; ${s[3].value ?? '-'}% are species brought by people. Where someone looked, not all that lives here.`,
  };
}
