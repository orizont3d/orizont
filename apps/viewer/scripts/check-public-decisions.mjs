// "Why this map?": the public build carries, of stories/decisions/30-decisions.json, only what the allow-list picks
// (scripts/story-decisions-lib.mjs: per published story, the day and the decision in each language). VITE_PUBLIC=1 npx
// vite build --outDir dist-public && node scripts/check-public-decisions.mjs dist-public FAIL (exit 1) when a text
// file of the build holds an internal value of the decisions file or an internal field name (confirmedNote, labelNote,
// sheetChallenge); when the decision of a day whose story is not shipped is in it; when a shipped story's picked
// decision is NOT in it (the table did not reach the app); or when the rule has nothing to read. Without the decisions
// file there is nothing to check: SKIP.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { TEXT_FILE } from './check-public-words-lib.mjs';
import { PUBLISHED, publicLeftOut } from './public-catalog.ts';
import { decisionProblems, storyIdReader } from './story-decisions-lib.mjs';

const dist = resolve(process.argv[2] ?? 'dist-public');
const root = resolve(import.meta.dirname, '../../..');
const file = join(root, 'stories/decisions/30-decisions.json');
if (!existsSync(join(dist, 'index.html'))) { console.error(`no ${dist}/index.html: build first`); process.exit(2); }
if (!existsSync(file)) { console.log('SKIP  the story decisions: no stories/decisions/30-decisions.json in this checkout'); process.exit(0); }
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = Object.fromEntries(walk(dist).filter((f) => TEXT_FILE.test(f)).map((f) => [f.slice(dist.length + 1), readFileSync(f, 'utf8')]));
const left = new Set(publicLeftOut(join(root, 'stories'), join(root, 'places')));
const shipped = PUBLISHED.filter((id) => !left.has(id));
const r = decisionProblems(files, JSON.parse(readFileSync(file, 'utf8')), shipped, storyIdReader(root));
const fails = [], ok = [];
(r.values ? ok : fails).push(`internal values of the decisions file to scan for: ${r.values || 'NONE (the rule would read nothing)'}`);
(r.leaks.length ? fails : ok).push(`no internal field of the decisions file in the build (${Object.keys(files).length} text files): ${r.leaks.length ? `FOUND ${r.leaks.slice(0, 12).join('; ')}${r.leaks.length > 12 ? ` (+${r.leaks.length - 12})` : ''}` : 'none'}`);
(r.unshipped.length ? fails : ok).push(`no decision of a story that is not shipped: ${r.unshipped.length ? `FOUND ${r.unshipped.join('; ')}` : 'none'}`);
(r.missing.length || !r.picked ? fails : ok).push(`the picked decisions of the shipped stories are in the build: ${r.missing.length ? `MISSING ${r.missing.join(', ')}` : r.picked ? `all ${r.picked}` : 'NONE picked'}`);
for (const l of ok) console.log(`PASS  ${l}`);
for (const l of fails) console.log(`FAIL  ${l}`);
process.exit(fails.length ? 1 : 0);
