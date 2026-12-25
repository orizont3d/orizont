// The words of "How it is made", English and Romanian. Claims here are checked against the repository: the standards
// named are the ones the code uses; "no banner" because there is no tracker or keyed service, and the only cookies are
// those the account needs.
export type AboutLang = 'en' | 'ro';

/** The ODbL sentence next to the OpenStreetMap credit. True = on for every visitor at launch; false = only with
 *  `?f=odbl`, and without it the page is as before. */
export const ODBL_DEFAULT = true;
// (read here, not through @orizont3d/core/feature-flags: the about page stays its own chunk, the app's chunks untouched)
export const odblOn = (search: string, byDefault: boolean = ODBL_DEFAULT): boolean => byDefault ||
  new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).some((s) => s.trim().toLowerCase() === 'odbl');

/** `link`: an address shown after the text. */
interface Card { name: string; text: string; link?: { href: string; label: string } }

export const COPY: Record<AboutLang, {
  title: string; eyebrow: string; positioning: string; maps: string; places: string; engine: string;
  chainEyebrow: string; chainTitle: string; chainLede: string; stages: Card[];
  sourcesEyebrow: string; sourcesTitle: string; sourcesLede: string; tier: string; tiers: Record<'A' | 'B' | 'C' | 'D', string>;
  daysEyebrow: string; daysTitle: string; noStory: string; placeNames: Record<string, string>;
  readEyebrow: string; readTitle: string; reading: Card[];
  openEyebrow: string; openTitle: string; open: Card[]; creditsTitle: string; odbl: string; footer: string;
}> = {
  en: {
    title: 'How MapTheClouds Map Stories is made',
    eyebrow: 'How it is made',
    positioning: 'Cartography-oriented 3D maps for the web: symbolized, fast and light, built on open data.',
    maps: 'MAPS', places: 'PLACES', engine: 'ENGINE',
    chainEyebrow: 'From raw data to the map',
    chainTitle: 'One chain, five stages',
    chainLede: 'Every layer goes the same way, for every place: the same steps, the same checks, the same file formats.',
    stages: [
      { name: 'Raw data', text: 'Open sources, each with its license and its level (A to D): the sources listed below.' },
      { name: 'Cleaning', text: 'Cut to the place, checked (heights over 100 m without floors are flagged, not drawn), unknown left unknown. Objects for one city.' },
      { name: 'Tiles', text: 'PMTiles: one file per layer, read in ranges straight from storage, no tile server. Files for one city.' },
      { name: 'Engine', text: 'MapLibre for the map, Three.js on the same WebGL context for light, weather and 3D. Modules, each a layer with its legend, list and limits.' },
      { name: 'The map', text: 'A story a day, its view, its time of day and its sources, exported frame by frame as a clip.' },
    ],
    sourcesEyebrow: 'Sources',
    sourcesTitle: 'Every source has a level',
    sourcesLede: 'A star per source. The level says how far it can go: A open for any use, B open but non-commercial or with conditions, C to check, D not to publish without an agreement.',
    tier: 'Level',
    tiers: { A: 'Open for any use, with attribution.', B: 'Open, but non-commercial or with conditions.', C: 'Our own models and cited figures, shown with how they were made.', D: 'Not published without a written agreement.' },
    daysEyebrow: '#30DayMapChallenge',
    daysTitle: 'The 30 days',
    noStory: 'to come',
    placeNames: { cluj: 'Cluj', manhattan: 'Manhattan', bristol: 'Bristol', floresti: 'Florești' },
    readEyebrow: 'Reading the map',
    readTitle: 'What the map says, and what it does not',
    reading: [
      { name: 'Unknown stays unknown', text: 'A building without a height is drawn low and gray, or as a see-through ghost: there, but not measured. Nothing is guessed into the color scale.' },
      { name: 'Models say they are models', text: 'Street lamps placed along the roads, roofs estimated from a footprint, a wet street after rain: each is named as a model in its legend.' },
      { name: 'Every layer names its source', text: 'The source, its license, its level and the date it was read, in the legend, the inspector and the clip\'s cartouche.' },
    ],
    openEyebrow: 'Open',
    openTitle: 'Open, all the way',
    open: [
      { name: 'Code', text: 'Apache-2.0. Every dependency under an open-source license, checked at each build. Source code:', link: { href: 'https://github.com/orizont3d/orizont', label: 'github.com/orizont3d/orizont' } },
      { name: 'Formats', text: 'PMTiles, vector tiles (MVT), GeoJSON, glTF / GLB for the 3D export, the MapLibre style specification.' },
      { name: 'No consent banner', text: 'No tracking and no API keys. Without an account the site sets no cookie; signing in sets only the cookies the account needs. The basemap and the relief come from open tile servers (OpenFreeMap, Mapterhorn), which see a visitor\'s address like any web server; the data are static files. The page sends speed numbers and short error reports to the site\'s own server, without cookies or identifiers, and the live layers go through the site\'s own proxy. Details:', link: { href: 'privacy.html', label: 'Privacy' } },
    ],
    creditsTitle: 'Sources and licenses',
    odbl: 'Data derived from OpenStreetMap is available under the Open Database License (ODbL) 1.0, and maps made with it carry the notice "© OpenStreetMap contributors".',
    footer: 'MapTheClouds Map Stories · OpenCity. Maps and code: MapTheClouds.',
  },
  ro: {
    title: 'Cum e făcut MapTheClouds Map Stories',
    eyebrow: 'Cum e făcut',
    positioning: 'Hărți 3D pentru web, gândite cartografic: simbolizate, rapide și ușoare, făcute din date deschise.',
    maps: 'HĂRȚI', places: 'LOCURI', engine: 'MOTOR',
    chainEyebrow: 'De la datele brute la hartă',
    chainTitle: 'Un lanț, cinci etape',
    chainLede: 'Fiecare strat trece pe același drum, pentru orice loc: aceiași pași, aceleași verificări, aceleași formate.',
    stages: [
      { name: 'Date brute', text: 'Surse deschise, fiecare cu licența și nivelul ei (A până la D): sursele de mai jos.' },
      { name: 'Curățare', text: 'Tăiate pe loc, verificate (înălțimile peste 100 m fără etaje sunt marcate, nu desenate), necunoscutul rămâne necunoscut. Obiecte pentru un oraș.' },
      { name: 'Tile-uri', text: 'PMTiles: un fișier pe strat, citit pe bucăți direct din stocare, fără server de tile-uri. Fișiere pentru un oraș.' },
      { name: 'Motor', text: 'MapLibre pentru hartă, Three.js pe același context WebGL pentru lumină, vreme și 3D. Module, fiecare un strat cu legenda, lista și limitele lui.' },
      { name: 'Hartă', text: 'O poveste pe zi, cu vederea, ora și sursele ei, exportată cadru cu cadru ca un clip.' },
    ],
    sourcesEyebrow: 'Surse',
    sourcesTitle: 'Fiecare sursă are un nivel',
    sourcesLede: 'O stea pe sursă. Nivelul spune cât de departe poate merge: A deschisă pentru orice folosire, B deschisă dar necomercială sau cu condiții, C de verificat, D nepublicată fără acord.',
    tier: 'Nivelul',
    tiers: { A: 'Deschisă pentru orice folosire, cu atribuire.', B: 'Deschisă, dar necomercială sau cu condiții.', C: 'Modele proprii și cifre citate, arătate împreună cu felul în care au fost făcute.', D: 'Nepublicată fără un acord scris.' },
    daysEyebrow: '#30DayMapChallenge',
    daysTitle: 'Cele 30 de zile',
    noStory: 'urmează',
    placeNames: { cluj: 'Cluj', manhattan: 'Manhattan', bristol: 'Bristol', floresti: 'Florești' },
    readEyebrow: 'Cum citești harta',
    readTitle: 'Ce spune harta, și ce nu spune',
    reading: [
      { name: 'Necunoscutul rămâne necunoscut', text: 'O clădire fără înălțime e desenată joasă și gri, sau ca o fantomă transparentă: e acolo, dar nemăsurată. Nimic nu e ghicit în scala de culoare.' },
      { name: 'Modelele spun că sunt modele', text: 'Felinarele așezate de-a lungul drumurilor, acoperișurile estimate din contur, strada udă după ploaie: fiecare e numit model în legenda lui.' },
      { name: 'Fiecare strat își spune sursa', text: 'Sursa, licența, nivelul și data citirii, în legendă, în inspector și în cartușul clipului.' },
    ],
    openEyebrow: 'Deschis',
    openTitle: 'Deschis, până la capăt',
    open: [
      { name: 'Cod', text: 'Apache-2.0. Fiecare dependență are o licență open-source, verificată la fiecare build. Codul sursă:', link: { href: 'https://github.com/orizont3d/orizont', label: 'github.com/orizont3d/orizont' } },
      { name: 'Formate', text: 'PMTiles, vector tiles (MVT), GeoJSON, glTF / GLB pentru exportul 3D, specificația de stil MapLibre.' },
      { name: 'Fără banner de consimțământ', text: 'Fără urmărire și fără chei API. Fără cont nu există cookie-uri; conectarea pune doar cookie-urile de care are nevoie contul. Harta de bază și relieful vin de pe servere de tile-uri deschise (OpenFreeMap, Mapterhorn), care văd adresa vizitatorului ca orice server web; datele sunt fișiere statice. Pagina trimite cifre de viteză și rapoarte scurte de erori către serverul site-ului, fără cookie-uri sau identificatori, iar straturile live trec prin proxy-ul site-ului. Detalii:', link: { href: 'privacy.html#ro', label: 'Confidențialitate' } },
    ],
    creditsTitle: 'Surse și licențe',
    odbl: 'Datele derivate din OpenStreetMap sunt disponibile sub Open Database License (ODbL) 1.0, iar hărțile făcute cu ele poartă mențiunea „© OpenStreetMap contributors”.',
    footer: 'MapTheClouds Map Stories · OpenCity. Hărți și cod: MapTheClouds.',
  },
};
