// The generator's sentences (spec 4.5): bilingual templates, 2-3 variants per fact kind and per beat, the seed picks one.
// A figure is ONLY a {layer.key} placeholder (filled by the app from the manifest); no number is ever typed here.
// Slots: {fig} = the figure with its unit, {whole} = the whole of a part, {title} = the module's own title,
// {place} = the place's name, {axis} = how a series runs (by hour, by year). American English; Romanian with its
// diacritics; no causal words; no em or en dash; at most 15 words a line once filled.
import type { FactKind } from './fact';

export interface Txt { en: string; ro: string }
const T = (en: string, ro: string): Txt => ({ en, ro });

/** The unit as written after a {layer.key} ('' = nothing after it; '%' sticks to the figure). */
export const UNIT_WORDS: Record<string, Txt> = {
  '%': T('%', '%'), km: T(' km', ' km'), km2: T(' sq km', ' km pătrați'), m: T(' m', ' m'), m2: T(' sq m', ' m pătrați'),
  mm: T(' mm', ' mm'), ha: T(' ha', ' ha'), min: T(' min', ' min'), h: T(' hours', ' ore'), s: T(' s', ' s'),
  days: T(' days', ' zile'), 'km/h': T(' km/h', ' km/h'), deg: T(' degrees', ' grade'), C: T(' °C', ' °C'),
  kWh: T(' kWh', ' kWh'), MWh: T(' MWh', ' MWh'), GWh: T(' GWh', ' GWh'), kWp: T(' kWp', ' kWp'), lei: T(' lei', ' lei'), pcs: T('', ''),
};

/** How a manifest series runs, by its `kind`. */
export const AXIS: Record<string, Txt> = {
  hours: T('by hour', 'pe ore'), years: T('by year', 'pe ani'), categories: T('by class', 'pe clase'), ordered: T('in order', 'în ordine'),
};

/** The figure-modelled mark (D9, gate G3): said on the same step as the figure. */
export const ESTIMATED = T('Estimated.', 'Estimat.');

/** The opening question when the module has none of its own (never used when it has). */
export const COVER_DEK: Txt[] = [
  T('A question asked of the open data of {place}.', 'O întrebare pusă datelor deschise din {place}.'),
  T('One map, one question, figures from the data.', 'O hartă, o întrebare, cifre din date.'),
];

/** Beat 2, the context: what is on the map. */
export const CONTEXT_CHAPTER: Txt[] = [
  T('What is on this map?', 'Ce arată harta aceasta?'),
  T('Where do we look first?', 'Unde ne uităm mai întâi?'),
  T('What does the map hold?', 'Ce cuprinde harta?'),
];
/** The context line with the layer's whole or its count. */
export const CONTEXT_LINE_FIG: Txt[] = [
  T('{title}: {fig} in the data.', '{title}: {fig} în date.'),
  T('{title}, in all: {fig}.', '{title}, în total: {fig}.'),
];
/** The context line with no figure. */
export const CONTEXT_LINE: Txt[] = [
  T('First, the whole map: {title}.', 'Întâi, toată harta: {title}.'),
  T('{title}, across {place}.', '{title}, în {place}.'),
];

/** Beat 3, the reveal: the chapter by kind. */
export const REVEAL_CHAPTER: Record<FactKind, Txt[]> = {
  count: [T('How many are on the map?', 'Câte sunt pe hartă?'), T('How many does the map count?', 'Câte numără harta?')],
  share: [T('What share is it?', 'Ce parte reprezintă?'), T('How large a part?', 'Cât de mare e partea?')],
  measure: [T('How much is it?', 'Cât măsoară?'), T('What does the figure say?', 'Ce spune cifra?')],
  'part-of': [T('How much of the whole?', 'Cât din întreg?'), T('What part of it all?', 'Ce parte din total?')],
  'series-peak': [T('When is the peak?', 'Când e vârful?'), T('Which hour stands out?', 'Care oră iese în evidență?')],
  'series-top': [T('Which class leads?', 'Care clasă conduce?'), T('What comes first?', 'Ce vine pe primul loc?')],
  'series-trend': [T('What changed over time?', 'Ce s-a schimbat în timp?'), T('Where is it going?', 'Încotro merge?')],
  'series-spread': [T('How far apart are the ends?', 'Cât de departe sunt capetele?'), T('How wide is the range?', 'Cât de larg e intervalul?')],
};
/** The reveal line of a single figure, by kind. */
export const FIGURE_LINE: Record<'count' | 'share' | 'measure' | 'part-of', Txt[]> = {
  count: [T('{title}: {fig} on the map.', '{title}: {fig} pe hartă.'), T('{title}, in figures: {fig}.', '{title}, în cifre: {fig}.')],
  share: [T('{title}: {fig}.', '{title}: {fig}.'), T('{title}, the share: {fig}.', '{title}, ponderea: {fig}.')],
  measure: [T('{title}: {fig}.', '{title}: {fig}.'), T('{title}, in the data: {fig}.', '{title}, în date: {fig}.')],
  'part-of': [T('{fig} out of {whole}.', '{fig} din {whole}.'), T('{title}: {fig} of {whole}.', '{title}: {fig} din {whole}.'), T('Of {whole}, {fig}.', 'Din {whole}, {fig}.')],
};
/** The line under a chart, by kind. */
export const SERIES_LINE: Record<'series-peak' | 'series-top' | 'series-trend' | 'series-spread', Txt[]> = {
  'series-peak': [T('{title}, {axis}: one hour rises above the rest.', '{title}, {axis}: o oră se ridică peste celelalte.'), T('Follow the clock: the peak is plain to see.', 'Urmărește ceasul: vârful se vede limpede.')],
  'series-top': [T('{title}, {axis}: one class leads the rest.', '{title}, {axis}: o clasă le întrece pe celelalte.'), T('The first bar is well ahead of the second.', 'Prima bară e mult înaintea celei de a doua.')],
  'series-trend': [T('{title}, {axis}: the line moves over time.', '{title}, {axis}: linia se mișcă în timp.'), T('Read the chart from the first year to the last.', 'Citește graficul de la primul an la ultimul.')],
  'series-spread': [T('{title}, {axis}: the lowest and the highest, side by side.', '{title}, {axis}: cel mai mic și cel mai mare, alături.'), T('From the lowest value to the highest.', 'De la cea mai mică valoare la cea mai mare.')],
};
/** The chart's headline (the takeaway) and dek (what it measures), by kind. */
export const CHART_HEADLINE: Record<'series-peak' | 'series-top' | 'series-trend' | 'series-spread', Txt[]> = {
  'series-peak': [T('One hour stands out', 'O oră iese în evidență'), T('The day has a peak', 'Ziua are un vârf')],
  'series-top': [T('One class leads', 'O clasă conduce'), T('The first is far ahead', 'Primul e mult înainte')],
  'series-trend': [T('The years do not stand still', 'Anii nu stau pe loc'), T('A change over the years', 'O schimbare de-a lungul anilor')],
  'series-spread': [T('A wide range', 'Un interval larg'), T('Far from even', 'Departe de egal')],
};
export const CHART_DEK: Txt[] = [T('{title}, {axis}.', '{title}, {axis}.')];

/** Beat 4, the comparison. */
export const COMPARE_CHAPTER: Txt[] = [
  T('And beside it?', 'Și alături?'),
  T('What else is on the same map?', 'Ce mai e pe aceeași hartă?'),
  T('How does it compare?', 'Cum se compară?'),
];
/** The comparison when no second figure is admitted: the same layer, another frame. */
export const COMPARE_WIDER_CHAPTER: Txt[] = [T('What does a wider view show?', 'Ce arată o privire mai largă?'), T('And from further away?', 'Și de mai departe?')];
export const COMPARE_WIDER_LINE: Txt[] = [T('{title}, one step back.', '{title}, cu un pas înapoi.'), T('{title}, from further out.', '{title}, de mai departe.')];

/** Beat 5, how we know: a completeness figure of the hero's layer. */
export const QUALITY_CHAPTER: Txt[] = [T('How do we know?', 'De unde știm?'), T('How complete is the data?', 'Cât de complete sunt datele?')];
export const QUALITY_LINE: Txt[] = [T('Complete in the data: {fig}.', 'Complet în date: {fig}.'), T('The data carry this detail for {fig}.', 'Datele au acest detaliu pentru {fig}.')];
export const UNKNOWN_LINE: Txt[] = [T('Unknown in the data: {fig}.', 'Necunoscut în date: {fig}.'), T('Left unknown by the data: {fig}.', 'Rămas necunoscut în date: {fig}.')];

/** Beat 6, the end: the question back to the viewer. */
export const END_QUESTION: Txt[] = [
  T('And on your street?', 'Și pe strada ta?'),
  T('What would you ask this map next?', 'Ce ai întreba harta data viitoare?'),
  T('Where would you look first?', 'Unde te-ai uita mai întâi?'),
];
/** The end card's dek: the source and the day it was read. */
export const END_DEK: Txt[] = [T('{source}, read {extracted}.', '{source}, citit la {extracted}.'), T('Data: {source}, read {extracted}.', 'Date: {source}, citite la {extracted}.')];
export const END_DEK_NO_SOURCE: Txt[] = [T('Data read {extracted}.', 'Date citite la {extracted}.')];

/** The story's objective (the app's card). */
export const OBJECTIVE: Txt[] = [
  T('{title}: one question, answered with figures from the data.', '{title}: o întrebare, cu răspuns din cifrele datelor.'),
];

/** The words of a hero's module: a short title and the opening question, reviewed for the rules (no typed number, RO
 *  diacritics). The modules' own texts are not used: their Romanian has no diacritics and some type a number (5.2 km2,
 *  10 minutes). A module missing here gives no hero (a word we do not have is not invented, spec 4.5). */
export const MODULE_TEXT: Record<string, { title: Txt; question: Txt }> = {
  'acces-parc-7': { title: T('The walk to a park', 'Drumul pe jos până la un parc'), question: T('How many residents can walk to a park?', 'Câți locuitori pot merge pe jos până la un parc?') },
  'copaci-lipsa': { title: T('The missing trees', 'Copacii care lipsesc'), question: T('On which streets are trees missing the most?', 'Pe ce străzi lipsesc cel mai mult copacii?') },
  'acces-mancare': { title: T('Access to food', 'Accesul la mâncare'), question: T('Where is food a short walk away, and where not?', 'Unde e mâncarea la câțiva pași, și unde nu?') },
  'marea-sunet': { title: T('The sea of sound', 'Marea de sunet'), question: T('How loud is the city, hour by hour?', 'Cât de zgomotos e orașul, oră cu oră?') },
  transport: { title: T('Public transport', 'Transportul public'), question: T('Where do the city lines run?', 'Pe unde merg liniile orașului?') },
  ziduri: { title: T('The city walls', 'Zidurile cetății'), question: T('What is left of the city walls?', 'Ce a rămas din zidurile orașului?') },
  recensamant: { title: T('Census against the model', 'Recensământul față de model'), question: T('Where do the global population maps go wrong?', 'Unde greșesc hărțile globale de populație?') },
  'sesizari-zgomot': { title: T('Noise complaints', 'Sesizări de zgomot'), question: T('Where do people complain about noise?', 'De unde se plâng oamenii de zgomot?') },
  'cladiri-3d': { title: T('The buildings', 'Clădirile'), question: T('How tall is the city, and where?', 'Cât de înalt e orașul, și unde?') },
  vedere: { title: T('The view', 'Vederea'), question: T('What can you see from here?', 'Ce se vede de aici?') },
  crestere: { title: T('How the city grew', 'Creșterea orașului'), question: T('When was each part of the city built?', 'Când s-a construit fiecare parte a orașului?') },
};

/** Fills the slots of a template in one language; a slot left without a value stays visible (a test catches it). */
export function fill(t: Txt, slots: Record<string, Txt | undefined>): Txt {
  const one = (s: string, lang: 'en' | 'ro') => s.replace(/\{(fig|whole|title|place|axis|source|extracted)\}/g, (m, k: string) => slots[k]?.[lang] ?? m);
  return { en: one(t.en, 'en'), ro: one(t.ro, 'ro') };
}
