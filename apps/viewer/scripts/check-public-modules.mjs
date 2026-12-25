// The public build checked on its MODULES, not on words: the module list the build wrote (dist-public.modules.json,
// scripts/public-allow-plugin.ts) against scripts/public-allow.json, tools/public-export/rules.json and the
// allow-list generated from the published stories (scripts/public-allow.mjs). FAIL (exit 1) with the file and its
// chunk on: a file of a private folder, a file rules.json classes studio / decide without a decided row, a story that
// is not published, a module or theme no published story needs, a flag module not on the list or a stripped flag's
// module, an html page not on the list, a module that must load only on demand in a chunk index.html loads or
// preloads. node scripts/check-public-modules.mjs dist-public
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fxAlwaysOn, fxPrivateNeeded, fxStrip, gateProblems, listFileOf, loadAllow, publicInputs, requiredContent, withExt } from './public-allow.mjs';

const dist = resolve(process.argv[2] ?? 'dist-public');
const root = resolve(import.meta.dirname, '../../..');
const file = listFileOf(dist);
if (!existsSync(join(dist, 'index.html'))) { console.error(`no ${dist}/index.html: build first`); process.exit(2); }
if (!existsSync(file)) { console.log(`FAIL  no module list ${file}: build with VITE_PUBLIC=1 (the plugin writes it)`); process.exit(1); }
const list = JSON.parse(readFileSync(file, 'utf8'));
const allow = loadAllow();
// The classes of tools/public-export/rules.json where that folder exists; the public repository has no such folder
// (every file in it is public), so there a module is never studio or decide by rule (the private folders still fail).
const exportLib = join(root, 'tools/public-export/lib.mjs');
const classOf = existsSync(exportLib) ? await import(pathToFileURL(exportLib).href).then(({ classify, loadRules }) => { const rules = loadRules(); return (m) => classify(m, rules).cls; }) : () => 'core';
const required = requiredContent(root, await publicInputs(root));
for (const k of fxAlwaysOn(join(root, 'apps/viewer/src'))) if (!required.fx.has(k)) required.fx.set(k, new Set(['on by default']));
const strip = new Map(Object.entries(allow.strip ?? {}).filter(([k]) => !k.startsWith('_')));
// the build's own switches, as it was built (dist-public.modules.json env)
for (const [f, r] of Object.entries(allow.stripUnless ?? {})) if (!f.startsWith('_') && !list.env?.[r.env]) strip.set(f, r.why);
for (const [f, why] of fxStrip(root, required.fx)) { const w = withExt(root, f); if (w) strip.set(w, why); }
const problems = gateProblems(list, { allow, classOf, required, strip });
// An effect the published content turns on that is a private piece (src/private-register-map.ts) would draw nothing
for (const x of fxPrivateNeeded(root, required.fx, allow.strip ?? {})) problems.push(`fx ${x.keys.join(' / ')} is turned on by the published content but its effect is private (slot ${x.slot}, src/core/private-slots.ts): make it public first`);
// and the other way: built WITH the variable, the file must be there (the accounts build shows Sign in)
for (const [f, r] of Object.entries(allow.stripUnless ?? {})) if (!f.startsWith('_') && list.env?.[r.env] && !list.modules[f]) problems.push(`built with ${r.env} but missing: ${f} (${r.why})`);
// what index.html loads before the app runs (its scripts and modulepreload links) holds nothing of `lazyOnly`
const index = readFileSync(join(dist, 'index.html'), 'utf8');
const first = [...index.matchAll(/<(?:script[^>]*src|link[^>]*rel="modulepreload"[^>]*href)="\.?\/?([^"]+\.js)"/g)].map((m) => m[1]);
for (const [mod, why] of Object.entries(allow.lazyOnly ?? {}).filter(([k]) => !k.startsWith('_'))) {
  const chunks = list.modules[mod]?.chunks ?? [];
  const hit = chunks.filter((c) => first.includes(c));
  if (hit.length) problems.push(`loaded before the app runs (index.html), must load only on demand: ${mod} in ${hit.join(', ')}: ${why}`);
}
const n = Object.keys(list.modules).length;
console.log(`${problems.length ? 'FAIL' : 'PASS'}  public modules (${n} modules, ${list.html.length} pages, ${required.stories.size} published stories, ${required.modules.size} modules, ${required.themes.size} themes, ${required.fx.size} fx keys generated; ${strip.size} stubbed)`);
for (const p of problems.slice(0, 80)) console.log(`FAIL  ${p}`);
if (problems.length > 80) console.log(`FAIL  (+${problems.length - 80} more)`);
process.exit(problems.length ? 1 : 0);
