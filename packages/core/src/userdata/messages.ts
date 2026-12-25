// What a person reads for each issue: a plain sentence and the next step, in both languages. The issue carries a code
// and numbers; the words are here (American English for `en`). Moved to the public core.
import { LIMITS } from './limits';
import { LONLAT } from './crs';
import type { Issue } from './types';
import type { Lang } from '../lang';

const MB = (b: string | undefined) => `${Math.round(Number(b ?? 0) / 1048576)} MB`;

export interface Words {
  /** The coordinate systems the reader knows, as "4326 (WGS 84), ...". */
  known: string;
  /** The formats it takes, for "Use ...". */
  formats: Record<Lang, string>;
  /** What to export an unsupported format to. */
  exportAs: Record<Lang, string>;
}
/** The free reader's words: WGS 84 only; the formats announced in v1: GeoJSON, CSV, GPX (KML is read, unannounced). */
export const FREE_WORDS: Words = {
  known: Object.entries(LONLAT).map(([k, v]) => `${k} (${v})`).join(', '),
  formats: { en: 'GeoJSON, CSV or GPX', ro: 'GeoJSON, CSV sau GPX' },
  exportAs: { en: 'GeoJSON', ro: 'GeoJSON' },
};

type Msg = (i: Issue, w: Words) => string;
const M: Record<Issue['code'], { en: Msg; ro: Msg }> = {
  EMPTY: { en: () => 'The file is empty.', ro: () => 'Fișierul este gol.' },
  TOO_BIG: { en: (i) => i.detail === 'memory' ? 'The file is too big for this browser tab to open. Convert it to PMTiles or GeoParquet and share a link.' : `The file is over ${MB(i.detail)}. Cut it down, or convert it to PMTiles (ogr2ogr, then pmtiles) and use a link.`, ro: (i) => i.detail === 'memory' ? 'Fișierul e prea mare pentru această filă. Convertește-l la PMTiles sau GeoParquet și trimite un link.' : `Fișierul depășește ${MB(i.detail)}. Taie-l sau convertește-l la PMTiles și folosește un link.` },
  EXTENSION: { en: (i, w) => `Files of type .${i.detail} are not accepted. Use ${w.formats.en}.`, ro: (i, w) => `Fișierele .${i.detail} nu sunt acceptate. Folosește ${w.formats.ro}.` },
  TYPE_MISMATCH: { en: () => 'The content of the file is not what its name says, so it was not opened.', ro: () => 'Conținutul fișierului nu corespunde numelui, deci nu a fost deschis.' },
  UNSUPPORTED_FORMAT: { en: (i, w) => `${i.detail} is not supported yet. Export it as ${w.exportAs.en} (ogr2ogr -f GeoJSON out.geojson in).`, ro: (i, w) => `${i.detail} nu este încă acceptat. Exportă-l ca ${w.exportAs.ro} (ogr2ogr -f GeoJSON out.geojson in).` },
  FORMAT_NOT_HERE: { en: (i, w) => `${i.detail === 'kmz' ? 'A KMZ file' : 'A zip file'} cannot be opened here. Unzip it and open the ${w.formats.en} file inside, saved in WGS 84 longitude / latitude.`, ro: (i, w) => `${i.detail === 'kmz' ? 'Un fișier KMZ' : 'Un fișier zip'} nu poate fi deschis aici. Dezarhivează-l și deschide fișierul ${w.formats.ro} din el, salvat în WGS 84 longitudine / latitudine.` },
  NOT_DATA: { en: (i) => i.detail === 'utf16' ? 'The file is saved as UTF-16 text. Save it as UTF-8 (in Excel: "CSV UTF-8") and try again.' : 'This is not a data file (it looks like a web page, an image, a program or binary data), so it was not opened.', ro: (i) => i.detail === 'utf16' ? 'Fișierul e salvat ca text UTF-16. Salvează-l ca UTF-8 (în Excel: "CSV UTF-8") și încearcă din nou.' : 'Nu este un fișier de date (pare pagină web, imagine, program sau date binare), deci nu a fost deschis.' },
  JSON_INVALID: { en: (i) => `The JSON is not valid${i.detail ? ` (${i.detail})` : ''}.`, ro: (i) => `JSON-ul nu este valid${i.detail ? ` (${i.detail})` : ''}.` },
  JSON_DEPTH: { en: () => 'The file nests data too deeply to be a map layer.', ro: () => 'Fișierul îmbrică datele prea adânc pentru un strat de hartă.' },
  XML_INVALID: { en: (i) => `The XML is not valid or is not the format it claims${i.detail ? ` (${i.detail})` : ''}.`, ro: (i) => `XML-ul nu este valid sau nu este formatul declarat${i.detail ? ` (${i.detail})` : ''}.` },
  XML_DOCTYPE: { en: () => 'The file declares a DTD or entities, which this tool never reads. Re-export it without them.', ro: () => 'Fișierul declară DTD sau entități, pe care această unealtă nu le citește. Reexportă-l fără ele.' },
  ZIP_INVALID: { en: () => 'The zip cannot be opened (damaged, or password-protected).', ro: () => 'Zip-ul nu poate fi deschis (deteriorat sau cu parolă).' },
  ZIP_TOO_MANY: { en: (i) => `The zip holds more than ${i.n} entries.`, ro: (i) => `Zip-ul are mai mult de ${i.n} intrări.` },
  ZIP_BOMB: { en: () => 'The zip would unpack to far more data than allowed, so it was not opened.', ro: () => 'Zip-ul s-ar dezarhiva în mult mai multe date decât e permis, deci nu a fost deschis.' },
  ZIP_PATH: { en: () => 'The zip has an entry with an unsafe path, so it was not opened.', ro: () => 'Zip-ul are o intrare cu cale nesigură, deci nu a fost deschis.' },
  ZIP_ENCRYPTED: { en: () => 'The zip is password-protected.', ro: () => 'Zip-ul are parolă.' },
  ZIP_NO_DATA: { en: () => 'The zip holds no .shp, GeoJSON, KML, GPX or CSV file.', ro: () => 'Zip-ul nu conține .shp, GeoJSON, KML, GPX sau CSV.' },
  SHP_INVALID: { en: (i) => `The Shapefile is damaged (${i.detail}).`, ro: (i) => `Shapefile-ul este deteriorat (${i.detail}).` },
  SHP_NO_PRJ: { en: () => 'The zip has no .prj file, so the coordinate system is unknown. Add the .prj, or choose the system below.', ro: () => 'Zip-ul nu are fișier .prj, deci sistemul de coordonate e necunoscut. Adaugă .prj sau alege sistemul mai jos.' },
  DBF_INVALID: { en: () => 'The attribute table (.dbf) is damaged.', ro: () => 'Tabelul de atribute (.dbf) este deteriorat.' },
  DBF_ENCODING: { en: (i) => `No .cpg file: text read as ${i.detail}. Check the accents.`, ro: (i) => `Fără fișier .cpg: textul a fost citit ca ${i.detail}. Verifică diacriticele.` },
  CRS_UNKNOWN: { en: (i, w) => `I cannot tell the coordinate system (${i.detail ?? 'not stated'}). Choose it below, or export in WGS 84. Known: ${w.known}.`, ro: (i, w) => `Nu pot afla sistemul de coordonate (${i.detail ?? 'nespecificat'}). Alege-l mai jos sau exportă în WGS 84. Cunoscute: ${w.known}.` },
  CRS_NOT_HERE: {
    en: (i) => `${i.detail === 'stereo70' ? 'The coordinates are not longitude / latitude; they look like Stereo 70 (EPSG:3844, meters).' : i.detail === 'none' ? 'The coordinates are not longitude / latitude and the file does not say its coordinate system.' : `The file is in ${i.detail}, not in longitude / latitude.`} Converting between coordinate systems is not available here, so nothing was moved. Save the file in WGS 84 (EPSG:4326) and open it again: in QGIS, Export > Save Features As, CRS EPSG:4326; or ogr2ogr -t_srs EPSG:4326 out.geojson in.`,
    ro: (i) => `${i.detail === 'stereo70' ? 'Coordonatele nu sunt longitudine / latitudine; par Stereo 70 (EPSG:3844, metri).' : i.detail === 'none' ? 'Coordonatele nu sunt longitudine / latitudine, iar fișierul nu spune sistemul de coordonate.' : `Fișierul este în ${i.detail}, nu în longitudine / latitudine.`} Conversia între sisteme de coordonate nu este disponibilă aici, deci nu s-a mutat nimic. Salvează fișierul în WGS 84 (EPSG:4326) și deschide-l din nou: în QGIS, Export > Save Features As, CRS EPSG:4326; sau ogr2ogr -t_srs EPSG:4326 out.geojson in.`,
  },
  CRS_UNSUPPORTED: { en: (i) => `${i.detail} is not supported: it is a different datum and a wrong guess would shift the data. Re-export in WGS 84 or Stereo 70 (EPSG:3844).`, ro: (i) => `${i.detail} nu este acceptat: alt datum, iar o ghicire greșită ar muta datele. Reexportă în WGS 84 sau Stereo 70 (EPSG:3844).` },
  CRS_NEEDED: { en: (i) => i.detail === 'stereo70' ? 'The coordinates are not longitude / latitude, but they fit Stereo 70 (EPSG:3844, meters) for Romania. Choose EPSG:3844 below and try again; the data is not moved until you do.' : 'The coordinates are not valid longitude / latitude and no coordinate system is stated. Choose it below.', ro: (i) => i.detail === 'stereo70' ? 'Coordonatele nu sunt longitudine / latitudine, dar se potrivesc cu Stereo 70 (EPSG:3844, metri) pentru România. Alege EPSG:3844 mai jos și încearcă din nou; datele nu sunt mutate până atunci.' : 'Coordonatele nu sunt longitudine / latitudine valide și nu e indicat sistemul. Alege-l mai jos.' },
  CRS_SUGGEST: { en: (i) => i.detail ?? '', ro: () => 'Stereo 70 reproiectat cu o transformare cu 7 parametri (precizie EPSG circa 3 m).' },
  CRS_OUT_OF_RANGE: { en: (i) => `After reprojecting from ${i.detail}, no coordinate falls on Earth. The coordinate system is probably wrong. Choose another below.`, ro: (i) => `După reproiectare din ${i.detail}, nicio coordonată nu cade pe Pământ. Sistemul e probabil greșit. Alege altul mai jos.` },
  CRS_AXES: { en: (i) => i.detail === 'check' ? 'The x column was read as easting (east) and y as northing. If your x is the northing, use "Swap axes" and check that the layer sits where you expect.' : `With ${i.detail} the data lands outside Romania. The axes may be swapped (northing first). Try "Swap axes".`, ro: (i) => i.detail === 'check' ? 'Coloana x a fost citită ca est, y ca nord. Dacă x al tău e nordul, folosește "Inversează axele" și verifică dacă stratul e unde te aștepți.' : `Cu ${i.detail} datele cad în afara României. Axele pot fi inversate (nord primul). Încearcă "Inversează axele".` },
  CSV_NO_COORDS: { en: (i) => `No coordinate columns found (columns: ${i.detail}). Name them lat and lon, or pick them below. Addresses are not converted to places.`, ro: (i) => `Nu am găsit coloane de coordonate (coloane: ${i.detail}). Numește-le lat și lon sau alege-le mai jos. Adresele nu se transformă în locuri.` },
  CSV_BAD_ROWS: { en: (i) => `${i.n} rows have no usable coordinates and were skipped.`, ro: (i) => `${i.n} rânduri nu au coordonate utilizabile și au fost sărite.` },
  CSV_EMPTY: { en: () => 'The table has no rows.', ro: () => 'Tabelul nu are rânduri.' },
  GEOM_INVALID: { en: (i) => `${i.n} features have an invalid geometry and were left out.`, ro: (i) => `${i.n} obiecte au geometrie invalidă și au fost lăsate afară.` },
  GEOM_REPAIRED: { en: (i) => `${i.n} rings or parts were closed or trimmed.`, ro: (i) => `${i.n} inele sau părți au fost închise sau tăiate.` },
  GEOM_NULL: { en: (i) => (i.detail ? `No usable geometry in ${i.n ?? 0} features.` : `${i.n} features have no geometry (shown in the table only if kept, so skipped).`), ro: (i) => (i.detail ? `Nicio geometrie utilizabilă în ${i.n ?? 0} obiecte.` : `${i.n} obiecte nu au geometrie și au fost sărite.`) },
  TOO_MANY: { en: (i) => `More than ${Number(i.n).toLocaleString('en-US')} features. Convert to PMTiles and use a link, or split the file.`, ro: (i) => `Mai mult de ${Number(i.n).toLocaleString('ro-RO')} obiecte. Convertește la PMTiles și folosește un link sau împarte fișierul.` },
  COLUMNS_CUT: { en: (i) => `${i.n} columns beyond the limit of ${LIMITS.columns} were dropped.`, ro: (i) => `${i.n} coloane peste limita de ${LIMITS.columns} au fost lăsate afară.` },
  TEXT_CUT: { en: (i) => `${i.n} long values were shortened for display.`, ro: (i) => `${i.n} valori lungi au fost scurtate pentru afișare.` },
  URL_INVALID: { en: (i) => `That is not a usable link${i.detail ? ` (${i.detail})` : ''}.`, ro: (i) => `Nu este un link utilizabil${i.detail ? ` (${i.detail})` : ''}.` },
  URL_SCHEME: { en: () => 'Only https links are accepted.', ro: () => 'Se acceptă doar linkuri https.' },
  URL_PRIVATE: { en: () => 'Links to this computer, a local network or a name with no domain (like "router") are not accepted.', ro: () => 'Linkurile către acest calculator, o rețea locală sau un nume fără domeniu (ca "router") nu sunt acceptate.' },
  URL_HOST: { en: (i) => `${i.detail} is not on the list of allowed sites.`, ro: (i) => `${i.detail} nu e pe lista siturilor permise.` },
  CONSENT_REQUIRED: { en: (i) => `Confirm that you want to load data from ${i.detail}.`, ro: (i) => `Confirmă că vrei să încarci date de la ${i.detail}.` },
  FETCH_FAILED: { en: () => 'The link could not be read to the end. Try again, or download the file and use "Choose a file".', ro: () => 'Linkul nu a putut fi citit până la capăt. Încearcă din nou sau descarcă fișierul și folosește "Alege un fișier".' },
  FETCH_CORS: { en: () => 'The server does not allow other sites to read this file (it sends no CORS permission), or it could not be reached. Download the file, then use "Choose a file" above: it opens the same way and stays on your device.', ro: () => 'Serverul nu permite altor site-uri să citească acest fișier (nu trimite permisiunea CORS) sau nu a putut fi accesat. Descarcă fișierul, apoi folosește "Alege un fișier" de mai sus: se deschide la fel și rămâne pe dispozitivul tău.' },
  FETCH_STATUS: { en: (i) => `The server answered ${i.detail}${i.detail === '404' ? ' (not found): check the link' : i.detail === '401' || i.detail === '403' ? ' (not allowed): the file is not public' : ''}.`, ro: (i) => `Serverul a răspuns ${i.detail}${i.detail === '404' ? ' (negăsit): verifică linkul' : i.detail === '401' || i.detail === '403' ? ' (nepermis): fișierul nu este public' : ''}.` },
  FETCH_TIMEOUT: { en: (i) => `The link did not finish within ${i.detail ?? LIMITS.fetchSeconds} seconds, so the read was stopped. Download the file and use "Choose a file".`, ro: (i) => `Linkul nu s-a terminat în ${i.detail ?? LIMITS.fetchSeconds} secunde, deci citirea a fost oprită. Descarcă fișierul și folosește "Alege un fișier".` },
  FETCH_ABORTED: { en: () => 'Reading the link was stopped. Nothing was added to the map.', ro: () => 'Citirea linkului a fost oprită. Nu s-a adăugat nimic pe hartă.' },
  URL_REDIRECT: { en: (i) => `The link redirected to another site, ${i.detail ?? ''}, so nothing was read from it. If you trust that site, paste its link instead.`, ro: (i) => `Linkul a trimis mai departe către alt site, ${i.detail ?? ''}, deci nu s-a citit nimic de acolo. Dacă ai încredere în acel site, lipește direct linkul lui.` },
  URL_TYPE: { en: (i) => `A link can bring GeoJSON or CSV only; this one holds ${i.detail === 'zip' ? 'a zip' : (i.detail ?? '').toUpperCase()}. Download it and use "Choose a file".`, ro: (i) => `Un link poate aduce doar GeoJSON sau CSV; acesta conține ${i.detail === 'zip' ? 'o arhivă zip' : (i.detail ?? '').toUpperCase()}. Descarcă-l și folosește "Alege un fișier".` },
  INTERNAL: { en: () => 'The file could not be read.', ro: () => 'Fișierul nu a putut fi citit.' },
};

export const describe = (i: Issue, lang: Lang, w: Words = FREE_WORDS): string => M[i.code][lang](i, w);
