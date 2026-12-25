// The served folders of the public build hold only what the shipped pages ask for (check-public-assets-lib.mjs). npm
// run build:public && node scripts/check-public-assets.mjs dist-public exit 1 on any failure
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assetProblems, filmsOf } from './check-public-assets-lib.mjs';
import { PUBLISHED } from './public-catalog.ts';

const dist = resolve(process.argv[2] ?? 'dist-public');
const stories = join(import.meta.dirname, '../../../stories');
const shipped = readdirSync(stories).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(stories, f), 'utf8'))).filter((s) => PUBLISHED.includes(s.id));
const { fails, ok } = assetProblems(dist, { films: [...new Set(filmsOf(shipped))] });
if (!shipped.length) fails.push('no shipped story read (published-stories.json): the films cannot be checked');
for (const o of ok) console.log(`ok   ${o}`);
for (const f of fails) console.log(`FAIL ${f}`);
console.log(fails.length ? `the served folders: ${fails.length} failures` : 'the served folders: only what the shipped pages ask for');
process.exit(fails.length ? 1 : 0);
