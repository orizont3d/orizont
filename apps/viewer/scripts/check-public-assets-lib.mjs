// The public build's static folders (copied from public/) hold only what the shipped pages ask for, the same rule as
// the public data folder (pipeline/public_data.py). A file of one of FOLDERS passes when its path, or its name, is in
// a shipped text file (the bundles, the pages), when it matches a TEMPLATE (a path the code builds at run time, each
// with where), or when it is a credit file the licences ask to keep. Fail-closed: no build, a folder of FOLDERS
// missing, an empty corpus, a folder in the build that is not in FOLDERS nor a build folder. The public build plays no
// music: no audio file anywhere; no GPS track; the films are only those of the shipped stories.
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, basename } from 'node:path';

export const FOLDERS = ['art-globe', 'basis', 'brand', 'clip', 'films', 'fonts', 'geo', 'globe', 'icons', 'og', 'space', 'start', 'textures'];
// the folders Vite writes (the bundles, the story pages): their files are the corpus, not assets
export const BUILD_FOLDERS = ['assets', 'zi'];
// paths the code builds from a template: the pattern, then where the code builds it
export const TEMPLATES = [
  [/^fonts\/[^/]+\/\d+-\d+\.pbf$/, 'the map glyphs: {fontstack}/{range}.pbf (map/glyphs, MapLibre)'],
  [/^icons\/turistic\/[a-z-]+\.svg$/, 'map/turistic/icons.ts: turistic/${name}.svg'],
  [/^space\/planets\/[a-z]+\.jpg$/, 'the planets: planets/${name}.jpg'],
  [/^textures\/lowpoly\/snowflake\d\.png$/, 'the low-poly snow: snowflake${i}.png'],
  [/^basis\/basis_transcoder\.(js|wasm)$/, 'three KTX2Loader.setTranscoderPath(basis/): loads both files by name'],
  [/^films\/[^/]+\/(index\.html|ro\.html|logo-[a-z]+\.svg|assets\/[^/]+)$/, 'a film is a built page: its own html, logos and bundles'],
  [/^brand\/maptheclouds-mark-(dark|light)\.svg$/, 'the brand mark: maptheclouds-mark-${mode}.svg'],
];
export const CREDIT_FILE = /(^|\/)(CREDITS\.md|README\.(md|txt)|LICENSE[^/]*|OFL\.txt)$/;
const AUDIO = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus)$/i;
const PRIVATE = /\.(gpx|env|bak|tmp)$|(^|\/)_work\/|(^|\/)\.env/i;
const TEXT = /\.(js|mjs|html|css|json|webmanifest|txt|svg)$/;

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = join(dir, e.name);
  const st = lstatSync(p);
  if (st.isSymbolicLink()) return [{ p, link: true }];
  return e.isDirectory() ? walk(p) : [{ p, link: false }];
});

/** films: the film folders the shipped stories name (story.steps[].film.dir, anywhere in a story). */
export const filmsOf = (o) => (Array.isArray(o) ? o.flatMap(filmsOf) : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => (k === 'film' && v?.dir ? [v.dir] : filmsOf(v))) : []);

export function assetProblems(dist, { films = [] } = {}) {
  const fails = [], ok = [];
  if (!existsSync(dist)) return { fails: [`no build at ${dist} (npm run build:public)`], ok, counts: {}, unasked: [] };
  const files = walk(dist).map((f) => ({ ...f, rel: relative(dist, f.p).split('\\').join('/') }));
  const corpus = files.filter((f) => !f.link && TEXT.test(f.rel) && !FOLDERS.some((d) => f.rel.startsWith(`${d}/`) && d !== 'clip' && d !== 'films'))
    .map((f) => readFileSync(f.p, 'utf8')).join('\n');
  if (corpus.length < 1000) fails.push('the corpus of shipped text is empty: nothing to read the asked-for files from');
  const top = readdirSync(dist, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  for (const d of top) if (!FOLDERS.includes(d) && !BUILD_FOLDERS.includes(d)) fails.push(`a folder no rule knows: ${d}/ (add it to FOLDERS with its rule, or keep it out of public/)`);
  for (const d of FOLDERS) if (!top.includes(d)) fails.push(`a served folder is missing from the build: ${d}/`);
  const counts = {}, unasked = [];
  for (const f of files) {
    if (f.link) { fails.push(`a link in the build: ${f.rel}`); continue; }
    if (AUDIO.test(f.rel)) fails.push(`an audio file (the public build plays no music): ${f.rel}`);
    if (PRIVATE.test(f.rel)) fails.push(`a private or working file: ${f.rel}`);
    const d = f.rel.split('/')[0];
    if (!FOLDERS.includes(d) || f.rel === d) continue;
    counts[d] = (counts[d] ?? 0) + 1;
    if (d === 'films' && !films.includes(f.rel.split('/')[1])) { fails.push(`a film no shipped story plays: ${f.rel}`); continue; }
    const asked = corpus.includes(f.rel) || corpus.includes(basename(f.rel)) || TEMPLATES.some(([re]) => re.test(f.rel)) || CREDIT_FILE.test(f.rel)
      || (d === 'clip' && /\.(html|json)$/.test(f.rel));   // the clips' text alternatives: pages linked from each other
    if (!asked) { unasked.push(f.rel); fails.push(`not asked for by any shipped page: ${f.rel}`); }
  }
  ok.push(`served folders: ${Object.entries(counts).map(([d, n]) => `${d} ${n}`).join(', ')}`);
  return { fails, ok, counts, unasked };
}
