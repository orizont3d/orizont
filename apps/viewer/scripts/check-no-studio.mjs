import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SIGNATURES = [/@theatre\//, /theatrejs/i, /Theatre\.js/, /__TheatreJS/, /studio\.initialize/, /BasicKeyframedTrack/, /PositionalSequence/];
const SCANNED = /\.(js|mjs|css|html|map|json|wasm|txt)$/;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

/** Throws when the folder is not a build (missing, no index.html, no .js): zero files read must never mean "clean". */
export function assertBuild(dist) {
  if (!existsSync(dist) || !statSync(dist).isDirectory()) throw new Error(`no folder ${dist}`);
  const files = walk(dist);
  if (!files.some((f) => f === join(dist, 'index.html'))) throw new Error(`${dist} has no index.html: not a build`);
  if (!files.some((f) => f.endsWith('.js'))) throw new Error(`${dist} has no .js file: not a build`);
  return files;
}

export function findStudio(dist) {
  return assertBuild(dist).filter((f) => SCANNED.test(f)).flatMap((f) => { const t = readFileSync(f, 'latin1'); return SIGNATURES.filter((r) => r.test(t)).map((r) => `${f}: ${r}`); });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let found;
  try { found = findStudio(process.argv[2] ?? 'dist'); } catch (e) { console.error(`FAIL  check-no-studio: ${e.message}`); process.exit(2); }
  if (found.length) { console.error('Theatre in the build:\n' + found.join('\n')); process.exit(1); }
  console.log('ok   no Theatre Studio or core in dist');
}
