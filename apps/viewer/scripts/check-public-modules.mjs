// The public build checked on its MODULES, not on words: the module list the build wrote (dist-public.modules.json,
// scripts/public-allow-plugin.ts) against scripts/public-allow.json and the allow-list generated from the published
// stories (scripts/public-allow.mjs). FAIL (exit 1) with the file and its chunk on: a story that is not published, a
// module or theme no published story needs, a flag module not on the list or a stripped flag's module, an html page not
// on the list, a module that must load only on demand in a chunk index.html loads or preloads. Every file of this
// repository is public; a file from outside it stops the build itself (scripts/public-content.ts).
//   node scripts/check-public-modules.mjs dist-public
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fxAlwaysOn, fxStrip, gateProblems, listFileOf, loadAllow, publicInputs, requiredContent, withExt } from './public-allow.mjs';

const dist = resolve(process.argv[2] ?? 'dist-public');
const root = resolve(import.meta.dirname, '../../..');
const file = listFileOf(dist);
if (!existsSync(join(dist, 'index.html'))) { console.error(`no ${dist}/index.html: build first`); process.exit(2); }
if (!existsSync(file)) { console.log(`FAIL  no module list ${file}: build with VITE_PUBLIC=1 (the plugin writes it)`); process.exit(1); }
const list = JSON.parse(readFileSync(file, 'utf8'));
const allow = loadAllow();
const required = requiredContent(root, await publicInputs(root));
for (const k of fxAlwaysOn(join(root, 'apps/viewer/src'))) if (!required.fx.has(k)) required.fx.set(k, new Set(['on by default']));
const strip = new Map(Object.entries(allow.strip ?? {}).filter(([k]) => !k.startsWith('_')));
// the build's own switches, as it was built (dist-public.modules.json env)
for (const [f, r] of Object.entries(allow.stripUnless ?? {})) if (!f.startsWith('_') && !list.env?.[r.env]) strip.set(f, r.why);
for (const [f, why] of fxStrip(root, required.fx)) { const w = withExt(root, f); if (w) strip.set(w, why); }
const problems = gateProblems(list, { allow, classOf: () => 'core', required, strip });
// built WITH the variable, the file must be there (the accounts build shows Sign in)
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
