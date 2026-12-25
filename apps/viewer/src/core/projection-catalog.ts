// The projections the app can draw (core/projection-morph.ts), described for a reader: what each one keeps, who made
// it and when, and where its formula here comes from. `project` and `morphPoint` take every id.
// What a projection keeps is said in the usual classes: conformal (angles, so local shapes), equal-area, equidistant
// (true scale along one family of lines only, named in the note), perspective (a view of the globe from a point), and
// compromise for the ones that keep none of these exactly; the note says which lines, if any, are at true scale.
// Authors and years: J. P. Snyder, "Map Projections: A Working Manual" (USGS Professional Paper 1395, 1987) and
// J. P. Snyder and P. M. Voxland, "An Album of Map Projections" (USGS Professional Paper 1453, 1989); Natural Earth
// and Equal Earth from their authors' papers (cited in core/projection-morph.ts). `year` is null where no single
// year can be given.
import { morphPoint, project, type Projection } from '@orizont3d/core/projection-morph';

export { morphPoint, project };
export type Keeps = 'conformal' | 'equal-area' | 'compromise' | 'equidistant' | 'perspective';
export interface CatalogEntry { id: Projection; name: { en: string; ro: string }; keeps: Keeps; keepsNote: { en: string; ro: string };
  author: string; year: number | null; sourceChecked: boolean; credit: string }

/** What a projection keeps, in a word or two, for the small line under its name on the morph's names row
 *  (ui/clip-overlay/projection-morph-draw.ts). The class is the entry's own `keeps`. */
export const KEEPS_SHORT: Record<Keeps, { en: string; ro: string }> = {
  conformal: { en: 'conformal · angles', ro: 'conformă · unghiuri' },
  'equal-area': { en: 'equal-area · sizes', ro: 'echivalentă · arii' },
  compromise: { en: 'compromise', ro: 'compromis' },
  equidistant: { en: 'equidistant · distances', ro: 'echidistantă · distanțe' },
  perspective: { en: 'perspective', ro: 'perspectivă' },
};

const D3 = 'd3-geo 3.1.1 (ISC)', D3P = 'd3-geo-projection 4.0.0 (ISC)', OWN = 'own code, from the published formula';

export const CATALOG: readonly CatalogEntry[] = [
  { id: 'mercator', name: { en: 'Mercator', ro: 'Mercator' }, keeps: 'conformal',
    keepsNote: { en: 'Conformal: angles are kept, so small shapes are right everywhere. Areas grow with latitude, without limit toward the poles, which the map cannot show.', ro: 'Conformă: unghiurile se păstrează, deci formele mici sunt corecte peste tot. Ariile cresc cu latitudinea, fără limită spre poli, pe care harta nu îi poate arăta.' },
    author: 'Gerardus Mercator', year: 1569, sourceChecked: false, credit: OWN },
  { id: 'naturalEarth', name: { en: 'Natural Earth', ro: 'Natural Earth' }, keeps: 'compromise',
    keepsNote: { en: 'Neither conformal nor equal-area: a compromise designed by eye for world maps, with moderate distortion of both shapes and areas.', ro: 'Nici conformă, nici echivalentă: un compromis desenat din ochi pentru hărți ale lumii, cu deformări moderate și ale formelor, și ale ariilor.' },
    author: 'Tom Patterson (polynomial form: Šavrič, Jenny, Patterson, Petrovič and Hurni, 2011)', year: 2008, sourceChecked: false, credit: `geoNaturalEarth1Raw, ${D3}` },
  { id: 'equalEarth', name: { en: 'Equal Earth', ro: 'Equal Earth' }, keeps: 'equal-area',
    keepsNote: { en: 'Equal-area: every region has its true share of the map. Shapes are distorted, most toward the edges and the poles.', ro: 'Echivalentă: fiecare regiune are partea ei adevărată din hartă. Formele sunt deformate, cel mai mult spre margini și spre poli.' },
    author: 'Bojan Šavrič, Tom Patterson and Bernhard Jenny', year: 2018, sourceChecked: false, credit: `geoEqualEarthRaw, ${D3}` },
  { id: 'perspective', name: { en: 'Globe (vertical perspective)', ro: 'Glob (perspectivă verticală)' }, keeps: 'perspective',
    keepsNote: { en: 'The globe as an eye at a finite distance sees it: less than half of the Earth at a time. Directions from the center point are true; neither conformal nor equal-area, with shapes and areas compressed toward the edge.', ro: 'Globul așa cum îl vede un ochi aflat la o distanță finită: mai puțin de jumătate din Pământ o dată. Direcțiile din punctul central sunt adevărate; nici conformă, nici echivalentă, cu formele și ariile comprimate spre margine.' },
    author: 'no single author (perspective views of the sphere have been studied since antiquity)', year: null, sourceChecked: false, credit: OWN },
  { id: 'vanDerGrinten', name: { en: 'Van der Grinten', ro: 'Van der Grinten' }, keeps: 'compromise',
    keepsNote: { en: 'Neither conformal nor equal-area: the whole world inside a circle, with areas greatly enlarged toward the poles.', ro: 'Nici conformă, nici echivalentă: toată lumea într-un cerc, cu ariile mult mărite spre poli.' },
    author: 'Alphons J. van der Grinten', year: 1904, sourceChecked: false, credit: `geoVanDerGrintenRaw, ${D3P}` },
  { id: 'eckert3', name: { en: 'Eckert III', ro: 'Eckert III' }, keeps: 'compromise',
    keepsNote: { en: 'Neither conformal nor equal-area. The parallels are straight and equally spaced, the meridians are arcs of ellipses, and each pole is a line half as long as the equator.', ro: 'Nici conformă, nici echivalentă. Paralelele sunt drepte și egal distanțate, meridianele sunt arce de elipsă, iar fiecare pol e o linie cât jumătate din ecuator.' },
    author: 'Max Eckert', year: 1906, sourceChecked: false, credit: `geoEckert3Raw, ${D3P}` },
  { id: 'eckert5', name: { en: 'Eckert V', ro: 'Eckert V' }, keeps: 'compromise',
    keepsNote: { en: 'Neither conformal nor equal-area. The parallels are straight and equally spaced, the meridians are sinusoids, and each pole is a line half as long as the equator.', ro: 'Nici conformă, nici echivalentă. Paralelele sunt drepte și egal distanțate, meridianele sunt sinusoide, iar fiecare pol e o linie cât jumătate din ecuator.' },
    author: 'Max Eckert', year: 1906, sourceChecked: false, credit: `geoEckert5Raw, ${D3P}` },
  { id: 'sinusoidal', name: { en: 'Sinusoidal', ro: 'Sinusoidală' }, keeps: 'equal-area',
    keepsNote: { en: 'Equal-area. Scale is true along the central meridian and along every parallel; shapes are sheared away from the central meridian.', ro: 'Echivalentă. Scara e adevărată pe meridianul central și pe fiecare paralelă; formele sunt înclinate departe de meridianul central.' },
    author: 'no single author (used by Jean Cossin in 1570; also called Sanson-Flamsteed)', year: 1570, sourceChecked: false, credit: `geoSinusoidalRaw, ${D3P}` },
  { id: 'mollweide', name: { en: 'Mollweide', ro: 'Mollweide' }, keeps: 'equal-area',
    keepsNote: { en: 'Equal-area: the whole world in an ellipse twice as wide as it is tall. Shapes are distorted, most toward the edges.', ro: 'Echivalentă: toată lumea într-o elipsă de două ori mai lată decât înaltă. Formele sunt deformate, cel mai mult spre margini.' },
    author: 'Carl B. Mollweide', year: 1805, sourceChecked: false, credit: `geoMollweideRaw, ${D3P}` },
  { id: 'cassini', name: { en: 'Cassini', ro: 'Cassini' }, keeps: 'equidistant',
    keepsNote: { en: 'Equidistant along the central meridian and along the lines that cross it at right angles: scale is true there. Neither conformal nor equal-area; distortion grows with the distance from the central meridian.', ro: 'Echidistantă pe meridianul central și pe liniile care îl taie în unghi drept: acolo scara e adevărată. Nici conformă, nici echivalentă; deformarea crește cu depărtarea de meridianul central.' },
    author: 'César-François Cassini de Thury', year: 1745, sourceChecked: false, credit: OWN },
  { id: 'conicEquidistant', name: { en: 'Equidistant conic', ro: 'Conică echidistantă' }, keeps: 'equidistant',
    keepsNote: { en: 'Equidistant along every meridian, and true to scale along its two standard parallels (here the equator and the sixtieth parallel north). Neither conformal nor equal-area.', ro: 'Echidistantă pe fiecare meridian și cu scara adevărată pe cele două paralele standard (aici ecuatorul și paralela de șaizeci de grade nord). Nici conformă, nici echivalentă.' },
    author: 'Joseph-Nicolas De l\'Isle (two standard parallels; a simpler form goes back to Ptolemy)', year: 1745, sourceChecked: false, credit: `geoConicEquidistantRaw, ${D3}` },
  { id: 'polyconic', name: { en: 'Polyconic', ro: 'Policonică' }, keeps: 'compromise',
    keepsNote: { en: 'Neither conformal nor equal-area. Scale is true along the central meridian and along every parallel; distortion grows quickly away from the central meridian, so it was made for narrow north-south sheets, not for the world.', ro: 'Nici conformă, nici echivalentă. Scara e adevărată pe meridianul central și pe fiecare paralelă; deformarea crește repede departe de meridianul central, așa că a fost făcută pentru foi înguste nord-sud, nu pentru toată lumea.' },
    author: 'Ferdinand R. Hassler', year: 1820, sourceChecked: false, credit: `geoPolyconicRaw, ${D3P}` },
  { id: 'robinson', name: { en: 'Robinson', ro: 'Robinson' }, keeps: 'compromise',
    keepsNote: { en: 'Neither conformal nor equal-area: a compromise set by a table of values chosen for the look of the whole world, not by a formula.', ro: 'Nici conformă, nici echivalentă: un compromis dat de un tabel de valori alese pentru felul în care arată toată lumea, nu de o formulă.' },
    author: 'Arthur H. Robinson', year: 1963, sourceChecked: false, credit: `geoRobinsonRaw, ${D3P}` },
];

/** The entry of one projection (undefined for the ones not in the catalog: the plate carrée and the orthographic globe). */
export const catalogOf = (id: Projection): CatalogEntry | undefined => CATALOG.find((e) => e.id === id);
