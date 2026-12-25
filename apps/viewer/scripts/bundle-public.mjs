import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { firstScreen, htmlAssets, limitOf, notFirstHits, overLimits, staleRules } from './bundle-public-lib.mjs';

const args = process.argv.slice(2);
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-public');
const write = args.includes('--write');
if (!existsSync(join(dist, 'index.html'))) { console.error(`bundle-public: no ${dist}/index.html; run npm run build:public first`); process.exit(2); }
const limitsFile = new URL('./bundle-public.json', import.meta.url);
const root = resolve(import.meta.dirname, '../../..');

const assets = readdirSync(join(dist, 'assets')).filter((f) => /\.(js|css)$/.test(f));
const read = (f) => (existsSync(join(dist, f)) ? readFileSync(join(dist, f), 'utf8') : null);
const size = new Map(assets.map((f) => { const b = readFileSync(join(dist, 'assets', f)); return [`assets/${f}`, { raw: b.length, gz: gzipSync(b).length }]; }));
// The content chunk (themes, places, modules, stories) is imported by main.tsx before the first render.
const eager = assets.filter((f) => /^content-.*\.js$/.test(f)).map((f) => `assets/${f}`);
const first = firstScreen(readFileSync(join(dist, 'index.html'), 'utf8'), read, eager).filter((f) => size.has(f));
const htmlCount = htmlAssets(readFileSync(join(dist, 'index.html'), 'utf8')).length;
const sum = (fs, k = 'gz') => fs.reduce((a, f) => a + (size.get(f)?.[k] ?? 0), 0);
const js = [...size.keys()].filter((f) => f.endsWith('.js'));
const workers = js.filter((f) => f.includes('worker'));
const lazy = js.filter((f) => !first.includes(f) && !workers.includes(f));
const measured = {
  firstScreenJs: sum(first.filter((f) => f.endsWith('.js'))),
  firstScreenCss: sum(first.filter((f) => f.endsWith('.css'))),
  allJs: sum(js),
  largestLazy: Math.max(0, ...lazy.map((f) => size.get(f).gz)),
};

const saved = existsSync(limitsFile) ? JSON.parse(readFileSync(limitsFile, 'utf8')) : null;
let limits = saved?.limits;
if (write || !limits) {
  limits = Object.fromEntries(Object.entries(measured).map(([k, v]) => [k, limitOf(v)]));
  writeFileSync(limitsFile, `${JSON.stringify({ measuredOn: new Date().toISOString().slice(0, 10), measured, limits }, null, 1)}\n`);
}

const kb = (b) => (b / 1024).toFixed(0);
const top = [...size.entries()].filter(([f]) => f.endsWith('.js')).sort((a, b) => b[1].gz - a[1].gz).slice(0, 15);
const over = overLimits(measured, limits);
// The chunks kept off the first screen (bundle-public-lib.mjs NOT_FIRST), fail-closed on a rule that names nothing
for (const f of notFirstHits(first)) over.push(`${f}: on the first screen, and it must load on demand`);
for (const r of staleRules([...size.keys()])) over.push(`${r}: names no chunk of this build; update NOT_FIRST`);
const lines = [
  '# The public bundle',
  '',
  `Measured ${new Date().toISOString().slice(0, 10)} by \`node scripts/bundle-public.mjs dist-public\` after \`npm run build:public\`. Sizes gzip (what the browser downloads from a compressing host), KB = 1024 bytes.`,
  '',
  '| Measure | Now KB | Limit KB (set + 5 %) |',
  '|---|---:|---:|',
  ...Object.keys(measured).map((k) => `| ${k} | ${kb(measured[k])} | ${kb(limits[k])} |`),
  '',
  `${js.length} JS chunks (${workers.length} workers), ${assets.length - js.length} stylesheets.`,
  '',
  '## The first screen (index.html, its static imports, the content chunk)',
  '',
  `${first.length} files: ${htmlCount} named by index.html (script and modulepreload links: the browser downloads them all before the app runs), the rest their static imports and the content chunk. The 25 largest:`,
  '',
  '| File | Raw KB | Gzip KB |',
  '|---|---:|---:|',
  ...[...first].sort((a, b) => size.get(b).gz - size.get(a).gz).slice(0, 25).map((f) => `| ${f.replace(/-[\w-]{8}\.(js|css)$/, '.$1')} | ${kb(size.get(f).raw)} | ${kb(size.get(f).gz)} |`),
  '',
  '## The 15 largest JS chunks',
  '',
  '| File | Raw KB | Gzip KB | First screen |',
  '|---|---:|---:|---|',
  ...top.map(([f, s]) => `| ${f.replace(/-[\w-]{8}\.js$/, '.js')} | ${kb(s.raw)} | ${kb(s.gz)} | ${first.includes(f) ? 'yes' : ''} |`),
  '',
];
// the report goes where the private repository keeps its reports; a checkout without that folder (the public one) prints only
if (existsSync(join(root, 'rapoarte'))) writeFileSync(join(root, 'rapoarte', 'o65-bundle.md'), lines.join('\n'));
for (const k of Object.keys(measured)) console.log(`${(measured[k] ?? 0) > limits[k] ? 'OVER' : 'ok  '} ${k}: ${kb(measured[k])} KB gzip (limit ${kb(limits[k])} KB)`);
if (over.length) console.error(`bundle-public: over the limit (raise it only on purpose: --write, with the reason in the commit) or a chunk back on the first screen:\n  ${over.join('\n  ')}`);
process.exit(over.length ? 1 : 0);
