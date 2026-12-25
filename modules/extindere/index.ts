// How Cluj-Napoca, Florești, Baciu and Apahida grew, 1975 to 2020. Each 100 m cell of GHSL GHS-AGE (an equal-area
// grid: every cell is exactly 1 ha) coloured by the epoch of its first construction, in three classes: before 1975,
// 1975 to 2000, after 2000. Counted per commune in hectares, so the comparison does not depend on the projection the
// map is drawn in. The figures come from pipeline/sources/urban_expansion.py.
import type { OdModule, Row, Stat } from '@opencity/viewer/core/module.ts';

const EPOCHS = [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020];
const NAMES: Record<string, string> = { cluj: 'Cluj-Napoca', floresti: 'Florești', baciu: 'Baciu', apahida: 'Apahida' };
// Same three classes and colours as the day-3 rings (module crestere): cold and dim when old, the terracotta when new.
const CLASS = { dark: ['#3e4a68', '#8a6f8c', '#c4523b'], light: ['#9da1b4', '#94627f', '#b2483a'] };
const ramp = (c: string[]) => [c[0], c[1], c[1], c[1], c[1], c[1], c[2], c[2], c[2], c[2]];

const extindere: OdModule = {
  id: 'extindere',
  engine: 'g5-people',
  title: { ro: 'Extinderea Clujului, Floreștiului, Baciului si Apahidei', en: 'The growth of Cluj-Napoca, Florești, Baciu and Apahida' },
  question: { ro: 'Cand s-a construit fiecare bucata, masurat in hectare reale?', en: 'When was each patch built, measured in true hectares?' },
  appliesTo: ['oras'],
  requires: ['expansion'],
  credits: () => ['ghsl', 'ancpi'],
  epochs: { field: 'epoch', values: EPOCHS, label: { ro: 'Construit pana in', en: 'Built by' }, note: { ro: 'epoca primei constructii, celula de 1 ha, nu anul cladirii', en: "epoch of first construction, 1 ha cell, not the building's year" } },
  limits: {
    ro: 'Satelit (GHSL GHS-AGE), celule de 100 m: o celula e "construita" daca are cladiri, oricat de putine. Epoca e cea a primei constructii: umplerea unui oras vechi (curti, parcele goale) nu apare ca extindere. Limitele comunelor sunt cele ANCPI; o celula apartine comunei care ii contine centrul.',
    en: 'Satellite (GHSL GHS-AGE), 100 m cells: a cell is "built" if it holds any buildings, however few. The epoch is that of first construction: infill in an old town (yards, empty plots) does not show as expansion. The commune outlines are ANCPI\'s; a cell belongs to the commune that holds its center.',
  },
  layers: (t) => [{
    id: 'extindere', type: 'fill', source: 'expansion', 'source-layer': 'expansion',
    metadata: { 'od:under-roads': true },
    paint: {
      'fill-color': ['step', ['get', 'epoch'], ramp(CLASS[t.mode])[0], ...EPOCHS.slice(1).flatMap((e, i) => [e, ramp(CLASS[t.mode])[i + 1]])] as never,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 14, 0.6] as never,
      'fill-outline-color': 'rgba(0,0,0,0)',
    },
  }],
  legend: (t) => [
    { label: { ro: 'construit pana in 1975', en: 'built by 1975' }, color: CLASS[t.mode][0], kind: 'fill' },
    { label: { ro: 'construit 1975-2000', en: 'built 1975-2000' }, color: CLASS[t.mode][1], kind: 'fill' },
    { label: { ro: 'construit dupa 2000', en: 'built after 2000' }, color: CLASS[t.mode][2], kind: 'fill' },
    { label: { ro: 'o celula = 1 ha, proiectie echivalenta', en: 'one cell = 1 ha, an equal-area grid' }, color: t.palette.ink, kind: 'point' },
  ],
  rows: (features) => {
    const out = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number>;
      if (!out.has(String(p.id))) out.set(String(p.id), { id: String(p.id), uat: String(p.uat), epoch: Number(p.epoch), ha: Number(p.ha) });
    }
    return [...out.values()];
  },
  listView: (rows) => {
    const by = new Map<string, { all: number; after: number }>();
    for (const r of rows) {
      const b = by.get(String(r.uat)) ?? { all: 0, after: 0 };
      b.all += Number(r.ha);
      if (Number(r.epoch) > 2000) b.after += Number(r.ha);
      by.set(String(r.uat), b);
    }
    return {
      caption: { ro: 'Suprafata construita din zona vizibila, pe comune', en: 'Built-up area in view, by commune' },
      columns: [
        { key: 'name', label: { ro: 'Comuna', en: 'Commune' } },
        { key: 'ha', label: { ro: 'Hectare construite', en: 'Built-up hectares' }, format: 'number' },
        { key: 'after', label: { ro: 'Din care dupa 2000 (%)', en: 'Of which after 2000 (%)' }, format: 'number' },
      ],
      rows: [...by.entries()].sort((a, b) => b[1].all - a[1].all).map(([k, v]): Row => ({ id: k, name: NAMES[k] ?? k, ha: Math.round(v.all), after: v.all ? Math.round((100 * v.after) / v.all) : null })),
    };
  },
  stats: (rows): Stat[] => {
    const all = rows.reduce((a, r) => a + Number(r.ha), 0);
    const after = rows.filter((r) => Number(r.epoch) > 2000).reduce((a, r) => a + Number(r.ha), 0);
    return [
      { label: { ro: 'Suprafata construita in zona vizibila', en: 'Built-up area in view' }, value: Math.round(all), unit: 'ha' },
      { label: { ro: 'Construit dupa 2000', en: 'Built after 2000' }, value: all ? Math.round((100 * after) / all) : null, unit: '%' },
    ];
  },
  distribution: (rows, t, lang) => {
    const c = CLASS[t.mode];
    const sum = (f: (e: number) => boolean) => rows.filter((r) => f(Number(r.epoch))).reduce((a, r) => a + Number(r.ha), 0);
    return [
      { label: lang === 'ro' ? 'pana in 1975' : 'by 1975', value: sum((e) => e <= 1975), color: c[0] },
      { label: '1975-2000', value: sum((e) => e > 1975 && e <= 2000), color: c[1] },
      { label: lang === 'ro' ? 'dupa 2000' : 'after 2000', value: sum((e) => e > 2000), color: c[2] },
    ].filter((d) => d.value > 0);
  },
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} ha construite în zona vizibilă, ${s[1].value ?? 'fără cifră'}% după 2000 (celule de 1 ha, proiecție echivalentă).`
    : `${p.name.en}: ${s[0].value} ha built in view, ${s[1].value ?? 'no figure'}% after 2000 (1 ha cells, an equal-area grid).`,
};

export default extindere;
