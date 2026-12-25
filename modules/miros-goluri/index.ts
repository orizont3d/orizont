// Where nothing is recorded, and the woods that count as a record. No wind rose, no contour lines, no neighborhood
// circles here: those have their own step (modules/miros-verde).
import type { LegendItem, OdModule } from '../../apps/viewer/src/core/module.ts';
import { HOW_LABEL } from '../../apps/viewer/src/core/smell-green.ts';
import mirosVerde from '../miros-verde/index.ts';

const GAP = '#E69F00', WOOD = '#009E73';

const mirosGoluri: OdModule = {
  ...mirosVerde,
  id: 'miros-goluri',
  engine: 'g4-environment',
  title: { ro: 'Unde nu e nimic înregistrat', en: 'Where nothing is recorded' },
  question: { ro: 'Unde nu are harta nicio sursă de miros și nicio pădure?', en: 'Where does the map hold no smell source and no wood?' },
  layers: (t) => {
    const tok = (t.layers ?? {}) as { patterns?: { noData?: string } };
    const noData = tok.patterns?.noData;
    const woods = mirosVerde.layers(t).filter((l) => /^miros-verde-(padure|nume)$/.test(l.id)).map((l) => ({ ...l, id: l.id.replace('miros-verde', 'miros-goluri') }));
    return [
      { id: 'miros-goluri-gol', type: 'fill', source: 'smell-green', filter: ['==', ['get', 'kind'], 'gap'] as never, paint: noData ? { 'fill-pattern': noData, 'fill-opacity': 0.9 } : { 'fill-color': GAP, 'fill-opacity': t.mode === 'dark' ? 0.16 : 0.38, 'fill-outline-color': GAP } },
      ...woods,
    ] as never;
  },
  legend: (): LegendItem[] => [
    { label: { ro: HOW_LABEL['nothing recorded'].ro, en: HOW_LABEL['nothing recorded'].en }, color: GAP, kind: 'fill' },
    { label: { ro: 'pădure cartată în OpenStreetMap', en: 'wood mapped in OpenStreetMap' }, color: WOOD, kind: 'fill' },
  ],
  // the same information as a table (WCAG: never only a picture): the woods in view, and the gap as its own row
  rows: (features) => {
    const byId = new Map<string, { id: string; name: string | null; area_ha: number | null; what: string }>();
    for (const f of features) {
      const p = f.properties as { id?: string; name?: string | null; area_ha?: number | null };
      if (f.layer.id === 'od:miros-goluri-padure' && p.id && !byId.has(p.id)) byId.set(p.id, { id: p.id, name: p.name ?? null, area_ha: p.area_ha ?? null, what: 'wood' });
      if (f.layer.id === 'od:miros-goluri-gol' && !byId.has('gap')) byId.set('gap', { id: 'gap', name: null, area_ha: null, what: 'nothing recorded' });
    }
    return [...byId.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Pădurile cartate din zona vizibilă și zonele fără nimic înregistrat (lipsa din date nu e lipsa mirosului)', en: 'The mapped woods in view and the areas with nothing recorded (absence in the data is not absence of smell)' },
    columns: [
      { key: 'what', label: { ro: 'Ce este', en: 'What it is' } },
      { key: 'name', label: { ro: 'Nume', en: 'Name' } },
      { key: 'area_ha', label: { ro: 'Suprafață (ha)', en: 'Area (ha)' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.area_ha ?? -1) - Number(a.area_ha ?? -1)),
  }),
  stats: (rows) => [
    { label: { ro: 'Păduri cartate în zona vizibilă', en: 'Mapped woods in view' }, value: rows.filter((r) => r.what === 'wood').length },
  ],
  story: (s, pl, lang) => lang === 'ro'
    ? `${pl.name.ro}: ${s[0].value} păduri cartate în zona vizibilă; zonele hașurate nu au nimic înregistrat în date, ceea ce nu înseamnă aer curat.`
    : `${pl.name.en}: ${s[0].value} mapped woods in view; the hatched areas have nothing recorded in the data, which does not mean clean air.`,
};

export default mirosGoluri;
