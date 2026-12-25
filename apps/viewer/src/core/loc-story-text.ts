// Every text of the "First tour" story (core/loc-story.ts), English and Romanian, in one place. A figure or a name
// reaches a line only as a `{layer.key}` token, filled when the story is played from the manifest the template returns
// with the story (each entry names its source). Nothing here is a typed number.
// The rules these lines are held to (core/loc-story.test.ts): at most 15 words a sentence, no digit, no long dash, no
// cause stated between two facts, a chapter is a question, the last line is a question back to the reader, Romanian
// with diacritics, American spelling. Where a line has variants the seed picks one; every variant is listed here.
import { WORLDCOVER_KEYS } from './loc-figures';
import type { Lang } from './types';

export type Text = Record<Lang, string>;
const L = (en: string, ro: string): Text => ({ en, ro });

/** The layers the tour can show, in the order of the descent (widest first). */
export const TOUR_LAYERS = ['landcover', 'growth', 'buildings'] as const;
export type TourLayer = (typeof TOUR_LAYERS)[number];

/** What a land cover class is, as the end of "this area is ...". The sentences are built from these below. */
const CLASS_IS: Record<(typeof WORLDCOVER_KEYS)[number], Text> = {
  tree: L('tree cover', 'acoperită de arbori'),
  shrub: L('shrubland', 'acoperită de arbuști'),
  grass: L('grassland', 'pajiște'),
  crop: L('cropland', 'teren agricol'),
  built: L('built-up ground', 'teren construit'),
  bare: L('bare or sparsely vegetated ground', 'teren gol sau cu vegetație rară'),
  snow: L('snow and ice', 'zăpadă și gheață'),
  water: L('permanent water', 'apă permanentă'),
  wetland: L('herbaceous wetland', 'zonă umedă ierboasă'),
  mangrove: L('mangrove', 'mangrovă'),
  moss: L('moss and lichen', 'mușchi și licheni'),
};
/** One sentence per class, with its own token: `first` for the largest class (it says the resolution), `next` for the second. */
const SHARE = Object.fromEntries(WORLDCOVER_KEYS.map((k) => [k, {
  first: L(`About {loc-landcover.${k}_pct}% of this area is ${CLASS_IS[k].en}, at reduced resolution.`, `Aproximativ {loc-landcover.${k}_pct}% din această zonă e ${CLASS_IS[k].ro}, la rezoluție redusă.`),
  next: L(`About {loc-landcover.${k}_pct}% is ${CLASS_IS[k].en}.`, `Aproximativ {loc-landcover.${k}_pct}% e ${CLASS_IS[k].ro}.`),
}])) as Record<(typeof WORLDCOVER_KEYS)[number], { first: Text; next: Text }>;

export const LOC_STORY_TEXT = {
  story: {
    challenge: 'First tour',
    title: L('A first tour of this place', 'Primul tur al acestui loc'),
    objective: L('See what open global data shows at this point, and what it lacks.', 'Vezi ce arată datele globale deschise în acest punct și ce le lipsește.'),
    cover: L('What does the map know about this place?', 'Ce știe harta despre locul acesta?'),
    dek: L('A first tour, from open global data.', 'Un prim tur, din date globale deschise.'),
  },

  where: {
    title: L('Where you are', 'Unde ești'),
    chapter: L('Where on Earth is this point?', 'Unde pe Pământ e punctul acesta?'),
    point: L('This point is at {loc.coords}.', 'Punctul acesta e la {loc.coords}.'),
    near: L('The nearest named place is {loc-near.name}, {loc-near.km} km away.', 'Cel mai apropiat loc cu nume e {loc-near.name}, la {loc-near.km} km.'),
    beside: L('The nearest named place is {loc-near.name}, right beside this point.', 'Cel mai apropiat loc cu nume e {loc-near.name}, chiar lângă acest punct.'),
    population: L('GeoNames records {loc-near.population} people there.', 'Populația înregistrată acolo de GeoNames: {loc-near.population}.'),
    noPopulation: L('GeoNames records no population for it.', 'GeoNames nu înregistrează populația lui.'),
    none: L('No named place lies within {loc-near.limit_km} km.', 'Niciun loc cu nume nu se află la mai puțin de {loc-near.limit_km} km.'),
    cueNear: [
      L('This point is {loc-near.km} km from {loc-near.name}.', 'Punctul acesta e la {loc-near.km} km de {loc-near.name}.'),
      L('The nearest named place is {loc-near.name}.', 'Cel mai apropiat loc cu nume e {loc-near.name}.'),
    ],
    cueBeside: [
      L('This point is right beside {loc-near.name}.', 'Punctul acesta e chiar lângă {loc-near.name}.'),
      L('The nearest named place is {loc-near.name}.', 'Cel mai apropiat loc cu nume e {loc-near.name}.'),
    ],
    cueNone: [
      L('No named place lies near this point.', 'Niciun loc cu nume nu e aproape de acest punct.'),
      L('This point has coordinates, and no name yet.', 'Punctul acesta are coordonate, dar încă niciun nume.'),
    ],
  },

  area: {
    title: L('The area', 'Zona'),
    chapter: L('What area does this tour cover?', 'Ce zonă acoperă acest tur?'),
    adminNamed: L('The line is the administrative boundary of {loc-area.name}.', 'Linia e limita administrativă pentru {loc-area.name}.'),
    admin: L('The line is an administrative boundary around this point.', 'Linia e o limită administrativă în jurul acestui punct.'),
    adminSource: L('It comes from {loc-area.source}.', 'Vine din {loc-area.source}.'),
    circle: L('The circle marks {loc-area.radius_km} km around this point.', 'Cercul marchează {loc-area.radius_km} km în jurul acestui punct.'),
    circleNot: L('It is not an administrative boundary.', 'Nu e o limită administrativă.'),
    cueAdmin: [
      L('This line is a real administrative boundary.', 'Linia aceasta e o limită administrativă reală.'),
      L('The tour stays inside this boundary.', 'Turul rămâne în interiorul acestei limite.'),
    ],
    cueCircle: [
      L('This circle is not an administrative boundary.', 'Cercul acesta nu e o limită administrativă.'),
      L('The tour stays inside this circle.', 'Turul rămâne în interiorul acestui cerc.'),
    ],
  },

  landcover: {
    title: L('Land cover', 'Acoperirea terenului'),
    chapter: L('What covers the ground here?', 'Ce acoperă terenul aici?'),
    what: L('Satellites sort the ground into classes such as trees, crops, built areas and water.', 'Sateliții împart terenul în clase precum arbori, culturi, zone construite și apă.'),
    source: L('The layer comes from {loc-landcover.source}.', 'Stratul vine din {loc-landcover.source}.'),
    /** The area's shares (core/loc-figures.ts), said only when they were counted: the two largest classes. */
    share: SHARE,
    pixels: L('Pixels are about {loc-landcover.pixel_m} m wide.', 'Pixelii au aproximativ {loc-landcover.pixel_m} m lățime.'),
    pixelsVersion: L('Pixels are about {loc-landcover.pixel_m} m wide, from {loc-landcover.version}.', 'Pixelii au aproximativ {loc-landcover.pixel_m} m lățime, din {loc-landcover.version}.'),
    cue: [
      L('Satellites sort this ground into classes.', 'Sateliții împart acest teren în clase.'),
      L('The colors show what covers the ground.', 'Culorile arată ce acoperă terenul.'),
    ],
  },

  growth: {
    title: L('When it was built', 'Când s-a construit'),
    chapter: L('When was this ground first built on?', 'Când s-a construit prima dată aici?'),
    what: L('This layer dates the first built surface of each cell, seen from satellites.', 'Stratul datează prima suprafață construită a fiecărei celule, văzută din satelit.'),
    not: L('It is not the year of any building.', 'Nu e anul vreunei clădiri.'),
    source: L('The layer comes from {loc-growth.source}.', 'Stratul vine din {loc-growth.source}.'),
    /** The area's figures (core/loc-figures.ts `builtFigures`), said only when they were counted. */
    built: L('About {loc-growth.built_pct}% of this area is built ground, at reduced resolution.', 'Aproximativ {loc-growth.built_pct}% din această zonă e teren construit, la rezoluție redusă.'),
    half: L('Half of that built ground dates from {loc-growth.half_year} or earlier.', 'Jumătate din acel teren construit datează din {loc-growth.half_year} sau mai devreme.'),
    few: L('Under one percent of this area is built ground, at reduced resolution.', 'Sub un procent din această zonă e teren construit, la rezoluție redusă.'),
    noBuilt: L('The layer holds no built ground in this area, at reduced resolution.', 'Stratul nu are teren construit în această zonă, la rezoluție redusă.'),
    pixels: L('Pixels are about {loc-growth.pixel_m} m wide.', 'Pixelii au aproximativ {loc-growth.pixel_m} m lățime.'),
    pixelsVersion: L('Pixels are about {loc-growth.pixel_m} m wide, from {loc-growth.version}.', 'Pixelii au aproximativ {loc-growth.pixel_m} m lățime, din {loc-growth.version}.'),
    cue: [
      L('The colors date the first built surface.', 'Culorile datează prima suprafață construită.'),
      L('This is the age of built ground, cell by cell.', 'Aceasta e vârsta terenului construit, celulă cu celulă.'),
    ],
  },

  buildings: {
    title: L('What is built', 'Ce e construit'),
    chapter: L('What is built here?', 'Ce e construit aici?'),
    count: L('{loc-buildings.count} building footprints are mapped in this area.', 'În această zonă sunt cartate {loc-buildings.count} amprente de clădiri.'),
    /** Romanian from 20 up, except when the last two digits are 01 to 19: "20 de amprente". */
    countDe: L('{loc-buildings.count} building footprints are mapped in this area.', 'În această zonă sunt cartate {loc-buildings.count} de amprente de clădiri.'),
    heights: L('{loc-buildings.known_pct}% have a height from a source; the rest are drawn at {loc-buildings.unknown_m} m.', '{loc-buildings.known_pct}% au o înălțime dintr-o sursă; restul sunt desenate la {loc-buildings.unknown_m} m.'),
    noHeights: L('None has a height from a source; all are drawn at {loc-buildings.unknown_m} m.', 'Niciuna nu are o înălțime dintr-o sursă; toate sunt desenate la {loc-buildings.unknown_m} m.'),
    allHeights: L('Each one has a height from a source.', 'Fiecare are o înălțime dintr-o sursă.'),
    modeled: L('{loc-buildings.modeled_pct}% of the heights come from a model.', '{loc-buildings.modeled_pct}% dintre înălțimi vin dintr-un model.'),
    none: L('No building is mapped inside this area.', 'Nicio clădire nu e cartată în această zonă.'),
    source: L('The footprints here come from {loc-buildings.source}.', 'Amprentele de aici vin din {loc-buildings.source}.'),
    notCounted: L('Their heights are not counted for this point yet.', 'Înălțimile lor nu sunt încă numărate pentru acest punct.'),
    cue: [
      L('Each shape is one mapped building footprint.', 'Fiecare formă e amprenta unei clădiri cartate.'),
      L('The buildings here come from open global data.', 'Clădirile de aici vin din date globale deschise.'),
    ],
    cueNone: [
      L('No building is mapped inside this area.', 'Nicio clădire nu e cartată în această zonă.'),
      L('The map shows no building here.', 'Harta nu arată nicio clădire aici.'),
    ],
  },

  sun: {
    title: L('The sun here', 'Soarele aici'),
    chapter: L('How long is the day here?', 'Cât ține ziua aici?'),
    long: L('On {loc-sun.long_date} the sun rises at {loc-sun.long_sunrise} and sets at {loc-sun.long_sunset}.', 'Pe {loc-sun.long_date} soarele răsare la {loc-sun.long_sunrise} și apune la {loc-sun.long_sunset}.'),
    lengths: L('That day has {loc-sun.long_length} of daylight; {loc-sun.short_date} has {loc-sun.short_length}.', 'Ziua aceea are {loc-sun.long_length} de lumină; {loc-sun.short_date} are {loc-sun.short_length}.'),
    solar: L('The hours are local solar time, computed from the longitude.', 'Orele sunt în timp solar local, calculat din longitudine.'),
    flat: L('The horizon is taken as flat.', 'Orizontul e considerat plat.'),
    polarDay: L('On {loc-sun.day_date} the sun does not set here.', 'Pe {loc-sun.day_date} soarele nu apune aici.'),
    polarNight: L('On {loc-sun.night_date} the sun does not rise here.', 'Pe {loc-sun.night_date} soarele nu răsare aici.'),
    cue: [
      L('The longest day lasts {loc-sun.long_length} here.', 'Cea mai lungă zi ține {loc-sun.long_length} aici.'),
      L('On the longest day the sun rises at {loc-sun.long_sunrise}, local solar time.', 'În cea mai lungă zi soarele răsare la {loc-sun.long_sunrise}, timp solar local.'),
    ],
    cuePolar: [
      L('On {loc-sun.day_date} the sun does not set here.', 'Pe {loc-sun.day_date} soarele nu apune aici.'),
      L('On {loc-sun.night_date} the sun does not rise here.', 'Pe {loc-sun.night_date} soarele nu răsare aici.'),
    ],
  },

  end: {
    title: L('What the map does not know', 'Ce nu știe harta'),
    chapter: L('What is missing here?', 'Ce lipsește aici?'),
    /** One line per layer the tour could not show: the map has no data for it at this point. */
    missing: {
      landcover: L('The map has no land cover data for this point.', 'Harta nu are date de acoperire a terenului pentru acest punct.'),
      growth: L('The map has no built-up age data for this point.', 'Harta nu are date despre vârsta construcțiilor pentru acest punct.'),
      buildings: L('The map has no building data for this point.', 'Harta nu are date despre clădiri pentru acest punct.'),
    } satisfies Record<TourLayer, Text>,
    /** The data exists for the point, and this build has no module that draws it. */
    notDrawn: {
      landcover: L('Land cover data exists here; this tour cannot draw it yet.', 'Există date de acoperire a terenului aici; turul acesta nu le poate desena încă.'),
      growth: L('Built-up age data exists here; this tour cannot draw it yet.', 'Există date despre vârsta construcțiilor aici; turul acesta nu le poate desena încă.'),
      buildings: L('Building data exists here; this tour cannot draw it yet.', 'Există date despre clădiri aici; turul acesta nu le poate desena încă.'),
    } satisfies Record<TourLayer, Text>,
    complete: L('Every layer of this tour has data here.', 'Fiecare strat al acestui tur are date aici.'),
    gap: L('A gap is not a zero.', 'Un gol nu e zero.'),
    page: L('It is a page nobody has written yet.', 'E o pagină pe care nu a scris-o nimeni încă.'),
    /** The one thing a visitor can do here: add their own data. */
    actions: L('You can add your own data.', 'Poți adăuga datele tale.'),
    cue: [
      L('Some pages of this map are still blank.', 'Unele pagini ale acestei hărți sunt încă goale.'),
      L('This map does not know everything here.', 'Harta aceasta nu știe totul aici.'),
    ],
    /** When every layer of the tour has data, the bullets name what the point's other global layers lack, from the
     *  registry's own answer for the point (core/layer-cascade/planet.ts); none lacking, no bullet. `{title}` is the
     *  layer's title, in lower case after the first word. */
    gaps: {
      'outside-coverage': L('The open data has no {title} for this point.', 'Datele deschise nu au {title} pentru acest punct.'),
      'no-global': L('No open global source has {title} here.', 'Nicio sursă globală deschisă nu are {title} aici.'),
      'global-not-cut': L('{Title}: global data exists, not on this map yet.', '{Title}: există date globale, încă nu pe această hartă.'),
    },
    question: [
      L('What do you know about this place that the map does not?', 'Ce știi tu despre locul acesta și harta nu știe?'),
      L('What would you add to this map first?', 'Ce ai adăuga mai întâi pe această hartă?'),
      L('Which layer of this place should be filled in first?', 'Care strat al acestui loc ar trebui completat primul?'),
    ],
  },

  /** Said after a line whose figure comes from a model (the generator's word, core/story-gen/phrases.ts). */
  estimated: L('Estimated.', 'Estimat.'),
  reduced: L('It is shown here at reduced resolution.', 'Aici e afișat la rezoluție redusă.'),

  /** The names of the sources of the figures the tour computes itself (the manifest's `source`, never on a line). */
  sources: {
    point: 'The point of the link (?loc=), rounded to four decimals',
    circle: 'A circle around the point, drawn by the tour; not an administrative boundary',
    sun: 'NOAA Solar Calculator formulas, from the latitude and the longitude of the point; local mean solar time; flat horizon',
    nearLimit: 'GeoNames, searched within the distance the tour names',
    drawing: 'The drawing rule for a building whose height is not known',
  },
} as const;

/** Every Text of the file, with its path: the report's list and the tests read this. */
export function allLocStoryTexts(): { path: string; text: Text }[] {
  const out: { path: string; text: Text }[] = [];
  const isText = (v: unknown): v is Text => !!v && typeof v === 'object' && typeof (v as Text).en === 'string' && typeof (v as Text).ro === 'string';
  const walk = (v: unknown, path: string) => {
    if (isText(v)) out.push({ path, text: v });
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  walk(LOC_STORY_TEXT, '');
  return out;
}
