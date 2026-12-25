// The public position checked on the built files, in `npm run check:public`: npx vite-node
// scripts/check-public-position.mts dist-public FAIL (exit 1) when a published file of a layer that carries people
// holds a point more precise than the schema's H3 cell, a cell finer than its resolution or under k, or a
// person-linked tile set; or when the app rule and schemas/public-position.vectors.json disagree. The data host is
// checked by privacy/tests/test_public_guard.py.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { distPositionProblems, isPositionCandidate, type PositionVectors } from '../src/privacy/dist-check.ts';

const dist = resolve(process.argv[2] ?? 'dist-public');
if (!existsSync(join(dist, 'index.html'))) { console.error(`no ${dist}/index.html: build first`); process.exit(2); }
const vectors = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../schemas/public-position.vectors.json'), 'utf8')) as PositionVectors;
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = walk(dist).map((f) => f.slice(dist.length + 1)).filter(isPositionCandidate)
  .map((path) => ({ path, text: /\.(geojson|geojsonl|json)$/i.test(path) ? readFileSync(join(dist, path), 'utf8') : '' }));
const r = distPositionProblems(files, vectors);
const what = `${r.checked} feature collections of ${files.length} candidate files; person-linked: ${r.personLinked.length ? r.personLinked.join(', ') : 'none published'}`;
if (r.problems.length) {
  console.log(`FAIL  person-linked positions rounded to H3 res ${vectors.res}, k >= ${vectors.kMin} (${what}):`);
  for (const p of r.problems.slice(0, 30)) console.log(`        ${p}`);
  if (r.problems.length > 30) console.log(`        (+${r.problems.length - 30})`);
  process.exit(1);
}
console.log(`PASS  person-linked positions rounded to H3 res ${vectors.res}, k >= ${vectors.kMin} (${what})`);
