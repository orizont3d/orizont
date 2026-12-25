// Two maps, one question: is it quiet? The residential and quiet streets in four categories
// (pipeline/sources/noise_agree.py, samples every 20 m where the official map has a band): quiet on both (our estimate
// under 53 dB and the official Lzsn band 50 dB or less), quiet on the official map only, quiet on ours only, quiet on
// neither. Categories only: the two indicators differ (the official Lzsn on facades after the plan's measures; ours a
// typical day level by road class), so no difference in dB is ever shown. Colour-blind safe (Okabe-Ito) and told apart
// without colour: the two "agree" categories solid, "official only" dashed, "ours only" dotted.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

// On a light theme the sky blue and the orange fall under 3:1 (2.1:1): the darker Okabe-Ito pair there
const LIGHT = { official_only: '#0072B2', ours_only: '#D55E00' } as Record<string, string>;
// The four categories live in the Core (apps/viewer/src/core/sound-agree.ts): the clip's sound legend draws them too,
// and the Core does not import a module
import { AGREE } from '../../apps/viewer/src/core/sound-agree.ts';
export { AGREE };

// Never under 2 px, or the dashes vanish at a low zoom
const width = ['interpolate', ['linear'], ['zoom'], 11, 2, 15, 4];
const ink = (t: { mode?: string }, id: string, c: string) => (t.mode === 'dark' ? c : LIGHT[id] ?? c);

const zgomotAcord: OdModule = {
  id: 'zgomot-acord',
  engine: 'g4-environment',
  certainty: 'likely',
  title: { ro: 'Două hărți, aceeași întrebare: e liniște?', en: 'Two maps, one question: is it quiet?' },
  question: { ro: 'Pe ce străzi rezidențiale spun ambele hărți că e liniște?', en: 'On which residential streets do both maps say it is quiet?' },
  appliesTo: ['oras'],
  requires: ['noise-agree'],
  credits: () => ['noise-estimate', 'cluj-noise-pa'],
  limits: {
    ro: 'Doar categorii: indicatorii diferă (oficial Lzsn pe fațade, după măsurile planului; al nostru un nivel tipic de zi după clasa drumului), deci nicio diferență în dB. Străzile rezidențiale și cele liniștite, eșantionate la 20 m acolo unde harta oficială are o bandă. Modele, nu măsurători.',
    en: 'Categories only: the indicators differ (the official Lzsn on facades, after the plan\'s measures; ours a typical day level by road class), so no difference in dB. The residential and quiet streets, sampled every 20 m where the official map has a band. Models, not measurements.',
  },
  layers: (t) => [
    { id: 'zgomot-acord', type: 'line', source: 'noise-agree', 'source-layer': 'agree', minzoom: 11, filter: ['in', ['get', 'cat'], ['literal', ['both_quiet', 'neither']]] as never,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['match', ['get', 'cat'], 'both_quiet', AGREE[0].color, AGREE[3].color] as never, 'line-width': width as never, 'line-opacity': 0.95 } },
    { id: 'zgomot-acord-oficial', type: 'line', source: 'noise-agree', 'source-layer': 'agree', minzoom: 11, filter: ['==', ['get', 'cat'], 'official_only'] as never,
      layout: { 'line-join': 'round', 'line-cap': 'butt' }, paint: { 'line-color': ink(t, 'official_only', AGREE[1].color), 'line-width': width as never, 'line-dasharray': AGREE[1].dash as never, 'line-opacity': 0.95 } },
    { id: 'zgomot-acord-noi', type: 'line', source: 'noise-agree', 'source-layer': 'agree', minzoom: 11, filter: ['==', ['get', 'cat'], 'ours_only'] as never,
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ink(t, 'ours_only', AGREE[2].color), 'line-width': width as never, 'line-dasharray': AGREE[2].dash as never, 'line-opacity': 0.95 } },
  ],
  // Each category with its own line (solid / dashed / dotted) and the theme's ink; the criteria said
  legend: (t) => AGREE.map((a) => ({ label: { en: `${a.label.en}${a.id === 'both_quiet' ? ' (ours under 53 dB, official Lzsn 50 dB or less)' : ''}`, ro: `${a.label.ro}${a.id === 'both_quiet' ? ' (al nostru sub 53 dB, oficial Lzsn 50 dB sau mai puțin)' : ''}` }, color: ink(t, a.id, a.color), kind: (a.id === 'official_only' ? 'dashed' : a.id === 'ours_only' ? 'dotted' : 'line') as 'line' | 'dashed' | 'dotted' })),
  rows: (features) => {
    const by = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as { id?: string; name?: string | null; cat?: string };
      if (!f.layer.id.startsWith('od:zgomot-acord')) continue;
      // a street id may run through several categories (noise_agree.py runs): one row per street and category
      const key = `${p.id}|${p.cat}`;
      if (p.id && !by.has(key)) by.set(key, { id: key, name: p.name ?? null, cat: p.cat ?? null });
    }
    return [...by.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Străzile din vedere, pe categorii (ambele hărți)', en: 'The streets in view, by category (both maps)' },
    columns: [{ key: 'name', label: { ro: 'Strada', en: 'Street' } }, { key: 'catLabel', label: { ro: 'Categoria', en: 'Category' } }],
    rows: rows.map((r) => ({ ...r, catLabel: AGREE.find((a) => a.id === r.cat)?.label[lang] ?? r.cat })),
  }),
  stats: (rows): Stat[] => AGREE.map((a) => ({ label: { en: `${a.label.en}: street runs in view`, ro: `${a.label.ro}: tronsoane în vedere` }, value: rows.filter((r) => r.cat === a.id).length, unit: '' })),
  story: (s, p, lang) => (lang === 'ro'
    ? `${p.name.ro}, străzile din vedere: ${s[0].value} liniștite pe ambele hărți, ${s[1].value} doar pe harta oficială, ${s[2].value} doar în estimarea noastră. Modele, nu măsurători.`
    : `${p.name.en}, the streets in view: ${s[0].value} quiet on both maps, ${s[1].value} on the official map only, ${s[2].value} on our estimate only. Models, not measurements.`),
};

export default zgomotAcord;
