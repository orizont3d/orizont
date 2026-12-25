// The two servers the browser checks run against (e2e/playwright.config.mjs starts and stops them):
//   node e2e/serve.mjs app <port>    the built app (dist/, `vite build` first) through `vite preview`, with ../../data at /data
//                                    (range requests, as PMTiles needs); with no data/ next to the app (CI), the stand-in
//                                    manifests of scripts/stand-in.mjs from a temporary folder, so data/ is never written.
//   node e2e/serve.mjs host <port>   a second origin that serves tests/embed-host.html only (the site that embeds the map).
// The deploy's own headers are NOT sent here: the embed check reads them from the deploy config files instead.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const [, , kind, portArg] = process.argv;
const port = Number(portArg);
const app = resolve(import.meta.dirname, '..');
const root = resolve(app, '../..');

/** The folder served at /data: the real one if it is there, else stand-in manifests for Manhattan and Cluj-Napoca. */
async function dataDir() {
  const real = join(root, 'data');
  if (existsSync(real)) return real;
  const { standInManifest } = await import('../scripts/stand-in.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'od-e2e-data-'));
  // Only the places this checkout has (the public export carries Manhattan alone).
  for (const id of ['manhattan', 'cluj-napoca'].filter((p) => existsSync(join(root, 'places', p, 'place.json')))) {
    mkdirSync(join(dir, id), { recursive: true });
    writeFileSync(join(dir, id, 'manifest.json'), JSON.stringify(standInManifest(id)));
  }
  console.log(`[serve] no data/ here: stand-in manifests in ${dir}`);
  return dir;
}

/** A file under `dir`, with range requests; `next()` when it is not there. */
function sendFile(dir, req, res, next) {
  const file = resolve(join(dir, decodeURIComponent((req.url ?? '').split('?')[0])));
  if (!file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) return next();
  const size = statSync(file).size;
  res.setHeader('Accept-Ranges', 'bytes');
  if (file.endsWith('.json')) res.setHeader('Content-Type', 'application/json');
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (!range) { res.setHeader('Content-Length', size); createReadStream(file).pipe(res); return; }
  const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
  if (start > end) { res.statusCode = 416; res.end(); return; }
  res.statusCode = 206;
  res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  res.setHeader('Content-Length', end - start + 1);
  createReadStream(file, { start, end }).pipe(res);
}

if (kind === 'app') {
  const { preview } = await import('vite');
  const dir = await dataDir();
  const data = { name: 'e2e-data', configurePreviewServer(server) { server.middlewares.use('/data', (req, res, next) => sendFile(dir, req, res, next)); } };
  const server = await preview({ root: app, plugins: [data], preview: { port, strictPort: true, host: '127.0.0.1', open: false } });
  server.printUrls();
} else if (kind === 'host') {
  const page = readFileSync(join(app, 'tests', 'embed-host.html'));
  createServer((req, res) => {
    if ((req.url ?? '/').split('?')[0] === '/' || req.url?.startsWith('/embed-host.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(page);
    } else { res.writeHead(404); res.end(); }
  }).listen(port, '127.0.0.1', () => console.log(`[serve] embed host on http://127.0.0.1:${port}/`));
} else {
  console.error('usage: node e2e/serve.mjs app|host <port>');
  process.exit(2);
}
