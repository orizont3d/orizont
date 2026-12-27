import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { TEXT_FILE, wordProblems } from './check-public-words-lib.mjs';
import { howtoIndexing } from './check-public-howto-lib.mjs';
import { vitalsProblems } from './check-public-vitals-lib.mjs';
import { basemapProblems, localCheck } from './check-public-basemap-lib.mjs';
import { foreignPlaces, internalStories, publicLeftOut, publicZones, PUBLIC_DAYS, PRIVATE_PLACES, PUBLIC_PLACES, PUBLISHED } from './public-catalog.ts';

const dist = resolve(process.argv[2] ?? 'dist-public');
const root = resolve(import.meta.dirname, '../../..');
// The same lists the build uses (public-catalog.ts: PUBLIC_PLACES, HELD_STORIES, PUBLIC_DAYS), not a copy
const places = readdirSync(join(root, 'places')).filter((d) => existsSync(join(root, 'places', d, 'place.json')));
const foreign = foreignPlaces(join(root, 'places'), PUBLIC_PLACES, join(root, 'stories'));
const stories = publicLeftOut(join(root, 'stories'), join(root, 'places'));
const fails = [], ok = [];
// A checkout with none of the private folders (public-allow.json privateDirs) is the public repository: it holds
// only the example's place and stories, so the rules about content it cannot hold (foreign places, internal stories,
// the public places it does not carry) have nothing to read there, and that is no failure
const privateDirs = Object.keys(JSON.parse(readFileSync(join(import.meta.dirname, 'public-allow.json'), 'utf8')).privateDirs ?? {}).filter((d) => !d.startsWith('_'));
const publicRepo = !privateDirs.some((d) => existsSync(join(root, d))) && places.every((p) => PUBLIC_PLACES.includes(p));
const storyFiles = readdirSync(join(root, 'stories')).filter((f) => f.endsWith('.json')).flatMap((f) => {
  try { return [JSON.parse(readFileSync(join(root, 'stories', f), 'utf8'))]; } catch (e) { fails.push(`story file unreadable, left out of every rule: stories/${f} (${e.message})`); return []; }
});
if (!existsSync(join(dist, 'index.html'))) { console.error(`no ${dist}/index.html: build first`); process.exit(2); }
if (!existsSync(join(dist, 'zi'))) fails.push('zi/ is missing from the build: the story pages are not there to check');
const pages = existsSync(join(dist, 'zi')) ? readdirSync(join(dist, 'zi')) : [];
for (const [name, list] of [['stories in stories/', storyFiles], ...(publicRepo ? [] : [['stories left out', stories], ['foreign places', foreign]]), ['places in places/', places], ['public places', PUBLIC_PLACES], ['places with public days', Object.keys(PUBLIC_DAYS)]]) {
  if (!list.length) fails.push(`empty list: ${name}: the rules below would read nothing and pass`);
}
const pageLeft = stories.filter((id) => pages.includes(id));
(pageLeft.length ? fails : ok).push(`zi/ pages of the stories left out: ${pageLeft.length ? pageLeft.join(', ') : `none of ${stories.length}`}`);
const assets = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js'));
const content = assets.filter((f) => f.startsWith('content-')).map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n');
if (!content) fails.push('no content chunk found (assets/content-*.js)');
const storyLeft = stories.filter((id) => content.includes(`id:\`${id}\``) || content.includes(`"id":"${id}"`));
(storyLeft.length ? fails : ok).push(`stories left out, absent from the content chunk: ${storyLeft.length ? `FOUND ${storyLeft.join(', ')}` : `all ${stories.length}`}`);
// The internal stories (lab-*, 00-*): never in the build, whatever their place.
const internal = internalStories(join(root, 'stories'));
const internalIn = internal.filter((id) => pages.includes(id) || content.includes(`id:\`${id}\``) || content.includes(`"id":"${id}"`));
(internalIn.length || (!internal.length && !publicRepo) ? fails : ok).push(`internal stories (lab-*, 00-*) absent: ${internalIn.length ? `FOUND ${internalIn.join(', ')}` : internal.length ? `all ${internal.length}` : 'NONE found in stories/ (the rule reads nothing)'}`);
const inContent = (id) => content.includes(`id:\`${id}\``) || content.includes(`"id":"${id}"`);
for (const [place, days] of Object.entries(PUBLIC_DAYS).filter(([p]) => PUBLIC_PLACES.includes(p) && (!publicRepo || places.includes(p)))) {
  const shipped = storyFiles.filter((s) => s.place === place && inContent(s.id)).map((s) => s.id).sort();
  const extra = shipped.filter((id) => !days.includes(id.slice(0, 2)));
  (extra.length || !shipped.length ? fails : ok).push(`${place}: only its launch days ship: ${extra.length ? `EXTRA ${extra.join(', ')}` : shipped.length ? shipped.join(', ') : 'NONE shipped'}`);
}
// Every shipped story has its proof of publication in scripts/published-stories.json
const shippedAll = storyFiles.filter((s) => inContent(s.id)).map((s) => s.id);
const noProof = shippedAll.filter((id) => !PUBLISHED.includes(id));
(noProof.length || !shippedAll.length ? fails : ok).push(`every shipped story has its proof of publication (published-stories.json): ${noProof.length ? `WITHOUT ${noProof.join(', ')}` : `all ${shippedAll.length}`}`);
// a place's catalog entry, found by its own bbox as the bundler writes it, in any chunk (the places ship in place-*.js)
const all = assets.map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n');
const bboxOf = (p) => JSON.parse(readFileSync(join(root, 'places', p, 'place.json'), 'utf8')).bbox;
// A place's own bbox, not a region box equal to it (firesRegion.bbox, after its `years`: the 1918 map's box is
// Romania's)
const hasPlace = (p) => { const b = bboxOf(p).join(',').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp(`(?<!"?years"?:\\[[\\d,]*\\],)"?bbox"?:\\[${b}\\]`).test(all); };
const placeLeft = foreign.filter(hasPlace);
(placeLeft.length ? fails : ok).push(`foreign places absent from the catalog: ${placeLeft.length ? `FOUND ${placeLeft.join(', ')}` : foreign.join(', ')}`);
// The zones published stories use stay in the build (not listed as cities, opened by their stories)
const zones = publicZones(join(root, 'places'), join(root, 'stories'));
const zoneOut = zones.filter((p) => { const b = bboxOf(p).join(','); return !(all.includes(`bbox:[${b}]`) || all.includes(`"bbox":[${b}]`)); });
(zoneOut.length ? fails : ok).push(`the zones of the published stories in the build: ${zoneOut.length ? `MISSING ${zoneOut.join(', ')}` : zones.join(', ')}`);
// The build carries exactly the public places and their zones, no other place entry
const kept = places.filter(hasPlace);
const extraPlaces = kept.filter((p) => !PUBLIC_PLACES.includes(p) && !zones.includes(p));
const missingPlaces = PUBLIC_PLACES.filter((p) => !kept.includes(p) && (!publicRepo || places.includes(p)));
(extraPlaces.length || missingPlaces.length ? fails : ok).push(`places in the build: exactly ${PUBLIC_PLACES.join(', ')} (+ zones): ${extraPlaces.length ? `EXTRA ${extraPlaces.join(', ')}` : ''}${missingPlaces.length ? ` MISSING ${missingPlaces.join(', ')}` : ''}${!extraPlaces.length && !missingPlaces.length ? kept.join(', ') : ''}`);
// and every story it ships belongs to a public place or plays in a zone of a published story (09-urban-rural-floresti in floresti)
const otherStories = storyFiles.filter((s) => !PUBLIC_PLACES.includes(s.place) && !zones.includes(s.place) && (content.includes(`id:\`${s.id}\``) || content.includes(`"id":"${s.id}"`))).map((s) => s.id);
(otherStories.length ? fails : ok).push(`stories of other places absent: ${otherStories.length ? `FOUND ${otherStories.slice(0, 20).join(', ')}${otherStories.length > 20 ? ` (+${otherStories.length - 20})` : ''}` : 'all'}`);
// A shipped story played as a film has its film in the build (15-sectiune-cluj: films/ziua15 was 404)
const filmsOf = (o) => (Array.isArray(o) ? o.flatMap(filmsOf) : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => (k === 'film' && v?.dir ? [v.dir] : filmsOf(v))) : []);
const filmMissing = storyFiles.filter((s) => inContent(s.id)).flatMap((s) => filmsOf(s).map((d) => [s.id, d])).filter(([, d]) => !existsSync(join(dist, 'films', d, 'index.html')));
(filmMissing.length ? fails : ok).push(`the films of the shipped stories are in the build: ${filmMissing.length ? `MISSING ${filmMissing.map(([s, d]) => `films/${d} (${s}; npm run build:films)`).join(', ')}` : 'all'}`);
// The private places are not in the build, nor any story playing in them
const privIn = PRIVATE_PLACES.filter((p) => kept.includes(p) || zones.includes(p));
const privStories = storyFiles.filter((s) => (PRIVATE_PLACES.includes(s.place) || (s.steps ?? []).some((st) => PRIVATE_PLACES.includes(st.place))) && inContent(s.id)).map((s) => s.id);
(privIn.length || privStories.length ? fails : ok).push(`private places out of the build (${PRIVATE_PLACES.join(', ')}): ${privIn.length || privStories.length ? `FOUND ${[...privIn, ...privStories].join(', ')}` : 'none'}`);
// EOX's Sentinel-2 cloudless layers from 2018 on are CC BY-NC-SA 4.0; only the 2016 / 2017 layers (CC BY 4.0) may ship
const allJs = assets.map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n');
const ncEox = [...new Set(allJs.match(/s2cloudless-20(1[89]|2\d)_\d+/g) ?? [])];
(ncEox.length ? fails : ok).push(`no non-commercial EOX imagery (2018+) in the build: ${ncEox.length ? `FOUND ${ncEox.join(', ')}` : 'none'}`);
// No absolute path of the building machine in any shipped text file (a dev-mode bundle leaks them)
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const homeLeaks = walk(dist).filter((f) => /\.(js|mjs|css|html|json|txt|xml|map|svg|webmanifest)$/.test(f) && /\/home\/[a-z_][a-z0-9_-]*\//.test(readFileSync(f, 'utf8'))).map((f) => f.slice(dist.length + 1));
(homeLeaks.length ? fails : ok).push(`no absolute home path in the build: ${homeLeaks.length ? `FOUND in ${homeLeaks.slice(0, 10).join(', ')}` : 'none'}`);
const index = readFileSync(join(dist, 'index.html'), 'utf8');
(/<title>[^<]*MapTheClouds Map Stories/.test(index) ? ok : fails).push('index.html title carries MapTheClouds Map Stories');
const about = existsSync(join(dist, 'about.html')) ? readFileSync(join(dist, 'about.html'), 'utf8') : '';
(/Oras Deschis|Oraș Deschis/.test(about) ? fails : ok).push('about.html without the old name');
// The public interface says nothing it cannot keep: no "Thirty layers", no "30 days in three minutes", no sample maps
// by the thirty, no "days available" / "unlocked" as a label, no date for the opening; counts come from the catalog (a
// story's own prose is data, not checked here)
const WORDS = [/Thirty layers/i, /Treizeci de straturi/i, /30 days in (three|3) minutes/i, /30 de zile în (trei|3) minute/i, /Tour: 30 days/i, /30 (sample )?maps/i, /days available/i, /zile disponibile/i, /Open to everyone from 8 December/i, /Din 8 decembrie, deschis/i, /:\s*["'`]\s*unlocked\s*["'`]/i];
const found = WORDS.map((re) => [re, all.match(re)?.[0]]).filter(([, hit]) => hit);
(found.length ? fails : ok).push(`no words the public build cannot keep (Thirty layers, 30 days in 3 minutes, days available, unlocked): ${found.length ? `FOUND ${found.map(([, h]) => JSON.stringify(h)).join(', ')}` : 'none'}`);
// The app's name is MapTheClouds Map Stories everywhere, so "Open City" as two words (case-sensitive, on word
// boundaries) is in no shipped text file, the films included; and no html page carries an unfilled placeholder, a
// square bracket opened on a capital letter, in its text or attributes (scripts, styles and comments are left out: the
// built JS and CSS legitimately write `[A-Z]`, `[E]`, `[B]`)
const words = wordProblems(Object.fromEntries(walk(dist).filter((f) => TEXT_FILE.test(f)).map((f) => [f.slice(dist.length + 1), readFileSync(f, 'utf8')])));
(words.oldName.length ? fails : ok).push(`no "Open City" as two words in the build (the name is MapTheClouds Map Stories): ${words.oldName.length ? `FOUND in ${words.oldName.slice(0, 12).join('; ')}${words.oldName.length > 12 ? ` (+${words.oldName.length - 12})` : ''}` : 'none'}`);
(words.placeholders.length ? fails : ok).push(`no unfilled placeholder ([CUI], [DENUMIRE PFA], [NR. ORC]) in the html pages: ${words.placeholders.length ? `FOUND in ${words.placeholders.slice(0, 12).join('; ')}` : `none in ${walk(dist).filter((f) => f.endsWith('.html')).length} pages`}`);
// The how-to guides are indexed, each with its canonical on the launch site; every other html page is a public one or
// carries noindex (check-public-howto-lib.mjs)
const howto = howtoIndexing(Object.fromEntries(walk(dist).filter((f) => f.endsWith('.html') || f === join(dist, '_headers')).map((f) => [f.slice(dist.length + 1), readFileSync(f, 'utf8')])));
(howto.problems.length ? fails : ok).push(`the how-to guides indexed with their canonical, the internal pages noindex: ${howto.problems.length ? `FOUND ${howto.problems.slice(0, 12).join('; ')}${howto.problems.length > 12 ? ` (+${howto.problems.length - 12})` : ''}` : `${howto.howto.length} guides`}`);
const vitals = vitalsProblems(Object.fromEntries(walk(dist).filter((f) => f.endsWith('.js') || f === join(dist, '_headers')).map((f) => [f === join(dist, '_headers') ? '_headers' : f.slice(dist.length + 1), readFileSync(f, 'utf8')])), process.env.VITE_VITALS_URL);
(vitals.problems.length ? fails : ok).push(`the Web Vitals sender only with VITE_VITALS_URL (${process.env.VITE_VITALS_URL || 'unset'}): ${vitals.problems.length ? `FOUND ${vitals.problems.join('; ')}` : vitals.sender.length ? `present, toward ${vitals.found.join(', ')}` : 'absent, no endpoint in the build'}`);
// With VITE_BASEMAP_BASE no OpenFreeMap tile, glyph, sprite or relief address is in the build and the CSP names our
// host instead (check-public-basemap-lib.mjs)
const basemapLocal = localCheck();
const basemap = basemapProblems(Object.fromEntries(walk(dist).filter((f) => /\.(js|json|html)$/.test(f) || f === join(dist, '_headers')).map((f) => [f === join(dist, '_headers') ? '_headers' : f.slice(dist.length + 1), readFileSync(f, 'utf8')])), process.env.VITE_BASEMAP_BASE, { local: basemapLocal });
if (basemap.skipped) console.log(`SKIP  the base map from our own copy: VITE_BASEMAP_BASE is unset and OD_LOCAL_CHECK=1 *** NOT A LAUNCH CHECK: this build reads OpenFreeMap's servers (${basemap.ofm.length} tile address(es)) ***`);
else (basemap.problems.length ? fails : ok).push(`the base map from our own copy with VITE_BASEMAP_BASE (${process.env.VITE_BASEMAP_BASE || 'unset'}): ${basemap.problems.length ? `FOUND ${basemap.problems.join('; ')}` : basemap.mirrored ? 'no OpenFreeMap tile address, our host in the CSP' : `UNSET: this build reads OpenFreeMap's servers (${basemap.ofm.length} tile address(es)); the launch build sets it`}`);
for (const l of ok) console.log(`PASS  ${l}`);
for (const l of fails) console.log(`FAIL  ${l}`);
process.exit(fails.length ? 1 : 0);
