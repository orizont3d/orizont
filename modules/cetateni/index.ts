// The local Declic / CampaniaMEA petitions of Cluj county, one point per petition that names a clear place (set by
// hand on OSM, pipeline/sources/petitions_declic.py), coloured by theme, sized by the square root of its signatures;
// the petitions without a clear place are in the full list only. Facts only (title, year, signatures, theme, result,
// link): declic.ro is CC BY-NC-ND 4.0.
import type { LegendItem, OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import type { Lang } from '../../apps/viewer/src/core/types.ts';
import { KIT_GREEN, KIT_OTHER } from '../../apps/viewer/src/core/kit-colors.ts';
import { petitionRadiusExpr } from '../../apps/viewer/src/core/petition-radius.ts';

// The themes with a colour (Okabe-Ito); the rest share one grey, said so in the legend.
const THEMES: { key: string; label: Record<Lang, string>; color: string }[] = [
  { key: 'transport', label: { ro: 'Transport și infrastructură', en: 'Transport and infrastructure' }, color: '#0072b2' },
  { key: 'mediu', label: { ro: 'Mediu, paduri, apa, aer', en: 'Environment, forests, water, air' }, color: '#009e73' },
  { key: 'urbanism', label: { ro: 'Locuire si urbanism', en: 'Housing and planning' }, color: '#e69f00' },
  { key: 'educatie', label: { ro: 'Educatie', en: 'Education' }, color: '#56b4e9' },
  { key: 'jocuri', label: { ro: 'Jocuri de noroc și adicții', en: 'Gambling and addictions' }, color: '#d55e00' },
  { key: 'drepturi', label: { ro: 'Drepturi si discriminare', en: 'Rights and discrimination' }, color: '#cc79a7' },
];
const OTHER = { ro: 'Alte teme', en: 'Other themes' };
const OTHER_COLOR = '#8a8f98';
const ALL_LABELS: Record<string, Record<Lang, string>> = {
  ...Object.fromEntries(THEMES.map((t) => [t.key, t.label])),
  animale: { ro: 'Animale', en: 'Animals' }, democratie: { ro: 'Democratie si alegeri', en: 'Democracy and elections' },
  justitie: { ro: 'Justiție și stat de drept', en: 'Justice and rule of law' }, munca: { ro: 'Salarii si munca', en: 'Wages and work' },
  sanatate: { ro: 'Sanatate', en: 'Health' }, energie: { ro: 'Energie si clima', en: 'Energy and climate' }, altele: { ro: 'Altele', en: 'Other' },
};
export const themeLabel = (key: unknown, lang: Lang) => ALL_LABELS[String(key)]?.[lang] ?? String(key ?? '');
const RESULT: Record<string, Record<Lang, string>> = { 'in curs': { ro: 'in curs', en: 'open' }, victorie: { ro: 'victorie declarata', en: 'declared win' }, necunoscut: { ro: 'necunoscut', en: 'unknown' } };
const resultLabel = (r: unknown, lang: Lang) => (r ? RESULT[String(r)]?.[lang] ?? String(r) : RESULT.necunoscut[lang]);
const PRECISION: Record<string, Record<Lang, string>> = { loc: { ro: 'locul numit', en: 'the named place' }, zona: { ro: 'cartierul / zona', en: 'the neighborhood / area' }, localitate: { ro: 'localitatea', en: 'the town' } };

const color = ['match', ['get', 'theme'], 'mediu', KIT_GREEN, KIT_OTHER];   // Only the environment thread in the kit's green, the rest in the neutral grey

const cetateni: OdModule = {
  id: 'cetateni',
  engine: 'p5-participation',
  title: { ro: 'Ce cer cetatenii', en: 'What the citizens ask' },
  question: { ro: 'Ce au cerut oamenii din Cluj-Napoca si Florești, si unde?', en: 'What have people in Cluj-Napoca and Florești asked for, and where?' },
  appliesTo: ['oras'],
  requires: ['petitions'],
  credits: () => ['declic', 'osm'],
  certainty: 'likely',
  cartoucheNote: { ro: 'Petitii, nu un sondaj; semnaturile nu sunt persoane unice', en: 'Petitions, not a poll; signatures are not unique people' },
  notice: {
    ro: 'Petițiile nu sunt un sondaj: arată ce a cerut comunitatea Declic, nu ce crede tot orașul. Semnăturile nu sunt persoane unice. Tema e atribuită automat (85-92% corect pe un eșantion verificat de mână), rezultatul e cel declarat pe platformă, iar locul e pus de mână pe hartă; petițiile fără un loc clar sunt doar în listă.',
    en: 'Petitions are not a poll: they show what the Declic community asked for, not what the whole city thinks. Signatures are not unique people. The theme is assigned automatically (85-92% right on a hand-checked sample), the result is the one declared on the platform, and the place is set by hand on the map; petitions without a clear place are in the list only.',
  },
  limits: {
    ro: 'Doar petitiile locale din Cluj-Napoca si Florești de pe Declic / CampaniaMEA, cu acordul scris al Declic din 16 nov 2026 (pentru Cluj-Napoca, extins la Florești); cele din alte localitati, fara localitate, fara categorie sau ascunse de moderare lipsesc, iar un loc din afara orasului ramane in lista. Pe harta: titlul scurt, anul, semnaturile, tema si linkul, fara textul petitiei si fara date despre semnatari.',
    en: 'Only the local petitions from Cluj-Napoca and Florești on Declic / CampaniaMEA, with the written agreement of Declic of 16 Nov 2026 (for Cluj-Napoca, extended to Florești); those from other places, without a place, without a category or hidden by moderation are missing, and a place outside the city stays in the list. On the map: the short title, the year, the signatures, the theme and the link, not the petition text and no signer data.',
  },
  fullList: {
    file: 'petitions-list.json',
    caption: { ro: 'Toate petițiile locale, și cele fără loc pe hartă', en: 'Every local petition, those without a place on the map too' },
    columns: [
      { key: 'title', label: { ro: 'Petitia', en: 'Petition' } },
      { key: 'year', label: { ro: 'An', en: 'Year' }, format: 'year' },
      { key: 'signatures', label: { ro: 'Semnaturi', en: 'Signatures' }, format: 'number' },
      { key: 'themeLabel', label: { ro: 'Tema', en: 'Theme' } },
      { key: 'where', label: { ro: 'Pe harta', en: 'On the map' } },
      { key: 'resultLabel', label: { ro: 'Rezultat', en: 'Result' } },
      { key: 'link', label: { ro: 'Link', en: 'Link' } },
    ],
    row: (r, lang) => ({
      ...r,
      themeLabel: themeLabel(r.theme, lang),
      resultLabel: resultLabel(r.result, lang),
      where: r.on_map ? `${r.place} (${PRECISION[String(r.precision)]?.[lang] ?? ''})` : `${lang === 'ro' ? 'nu' : 'no'}: ${r.why_not ?? ''}`,
    }),
  },
  layers: (t) => [
    { id: 'cetateni', type: 'circle', source: 'petitions',
      layout: { 'circle-sort-key': ['case', ['==', ['get', 'theme'], 'mediu'], ['-', 0, ['get', 'signatures']], ['-', -1000000, ['get', 'signatures']]] as never },   // grey first, green on top
      paint: {
        'circle-color': color as never,
        // Square root: a petition of 15 signatures stays visible beside one of 15,000.
        'circle-radius': petitionRadiusExpr() as never,
        'circle-opacity': 0.82,
        'circle-stroke-color': t.mode === 'dark' ? t.palette.bg : (t.ui?.['text-primary'] ?? t.palette.ink), 'circle-stroke-width': 1.2,
      } },
  ],
  legend: (): LegendItem[] => [
    { label: { ro: 'Petitii de mediu', en: 'Environment petitions' }, color: KIT_GREEN, kind: 'point' as const },
    { label: { ro: 'Alte petitii', en: 'Other petitions' }, color: KIT_OTHER, kind: 'point' as const },
  ],
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:cetateni') continue;
      const p = f.properties as Record<string, string | number | null>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), title: p.title ?? null, year: p.year ?? null, signatures: p.signatures ?? null, theme: p.theme ?? null, place: p.place ?? null, result: p.result ?? null, link: p.link ?? null });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Petitiile cu loc din zona vizibila', en: 'Placed petitions in view' },
    columns: [
      { key: 'title', label: { ro: 'Petitia', en: 'Petition' } },
      { key: 'year', label: { ro: 'An', en: 'Year' }, format: 'year' },
      { key: 'signatures', label: { ro: 'Semnaturi', en: 'Signatures' }, format: 'number' },
      { key: 'themeLabel', label: { ro: 'Tema', en: 'Theme' } },
      { key: 'place', label: { ro: 'Loc', en: 'Place' } },
      { key: 'resultLabel', label: { ro: 'Rezultat', en: 'Result' } },
      { key: 'link', label: { ro: 'Link', en: 'Link' } },
    ],
    rows: rows.map<Row>((r) => ({ ...r, themeLabel: themeLabel(r.theme, lang), resultLabel: resultLabel(r.result, lang) })).sort((a, b) => Number(b.signatures) - Number(a.signatures)),
  }),
  stats: (rows): Stat[] => {
    const by = new Map<string, number>();
    for (const r of rows) by.set(String(r.theme), (by.get(String(r.theme)) ?? 0) + 1);
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    return [
      { label: { ro: 'Petitii cu loc in zona vizibila', en: 'Placed petitions in view' }, value: rows.length },
      { label: { ro: 'Semnaturi (nu persoane unice)', en: 'Signatures (not unique people)' }, value: rows.reduce((a, r) => a + Number(r.signatures ?? 0), 0) },
      { label: { ro: 'Tema cu cele mai multe petitii', en: 'Theme with the most petitions' }, value: top ? top[0] : null },
    ];
  },
  distribution: (rows, _t, lang) => {
    const by = new Map<string, number>();
    for (const r of rows) { const k = THEMES.some((t) => t.key === r.theme) ? String(r.theme) : 'other'; by.set(k, (by.get(k) ?? 0) + 1); }
    return [...THEMES.map((t) => ({ label: t.label[lang], value: by.get(t.key) ?? 0, color: t.color })), { label: OTHER[lang], value: by.get('other') ?? 0, color: OTHER_COLOR }].filter((d) => d.value > 0);
  },
  story: (s, p, lang) => {
    const theme = s[2].value === null ? null : themeLabel(s[2].value, lang).toLowerCase();
    return lang === 'ro'
      ? `${p.name.ro}: ${s[0].value} petitii locale cu loc in zona vizibila, ${Number(s[1].value).toLocaleString('ro-RO')} de semnaturi${theme ? `; cele mai multe despre ${theme}` : ''}. Petitiile nu sunt un sondaj.`
      : `${p.name.en}: ${s[0].value} placed local petitions in view, ${Number(s[1].value).toLocaleString('en-US')} signatures${theme ? `; most of them about ${theme.toLowerCase()}` : ''}. Petitions are not a poll.`;
  },
};

export default cetateni;
