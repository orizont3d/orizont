// The public build's allow-list and its gate:
//   - requiredContent(root): GENERATED from the published stories (scripts/published-stories.json, the held ones apart),
//     the public places, the public UI (the layer list of each place, the theme picker): the modules, themes and fx keys
//     the public build needs, each with why;
//   - fxStrip(root, required): the effect modules wire-later.ts loads only when an fx key no story or public theme names
//     is on: stubbed out of the public build;
//   - gateProblems(list, ctx): the check of the build's module list (written by public-allow-plugin.ts) against
//     public-allow.json, rules.json (tools/public-export) and the generated content. Empty = PASS.
// Pure where it can be (the test feeds fixtures); the readers take the repository root.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';

export const ALLOW_FILE = new URL('./public-allow.json', import.meta.url);
export const loadAllow = (file = ALLOW_FILE) => JSON.parse(readFileSync(file, 'utf8'));
/** The module list the public build writes beside its folder (dist-public -> dist-public.modules.json). */
export const listFileOf = (dist) => `${resolve(dist)}.modules.json`;

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const dirsWith = (path, file) => (existsSync(path) ? readdirSync(path).filter((d) => existsSync(join(path, d, file))).sort() : []);
const add = (m, id, why) => { if (!m.has(id)) m.set(id, new Set()); m.get(id).add(why); };

/** The strings under keys matching `rx`, anywhere in a value. */
function keyed(o, rx, key = '', out = new Set()) {
  if (typeof o === 'string') { if (rx.test(key)) out.add(o); }
  else if (Array.isArray(o)) o.forEach((v) => keyed(v, rx, key, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) keyed(v, rx, k, out);
  return out;
}
/** Every fx key a value names under an `fx` object, at any depth (a step, a theme, a preset), whatever its value. */
function fxKeys(o, out = new Set()) {
  if (Array.isArray(o)) o.forEach((v) => fxKeys(v, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'fx' && v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach((x) => out.add(x)); fxKeys(v, out); }
  return out;
}

/** The repository's own content folders; a build may name others (scripts/content-roots.ts). */
const ownDirs = (root) => ({ stories: join(root, 'stories'), places: join(root, 'places') });

/**
 * What the public build needs, generated. `published`: the story ids that ship; `places`: the public places and the
 * zones of their stories. Returns { stories, modules, themes, fx } as Map id -> Set of reasons.
 */
/** The modules a point's own map opens with (core/loc-place.ts LOC_OPEN_MODULES, kept equal by public-allow.test.ts).
 *  No story or place names them, so they are required here: without them the public point would open with no layer. */
export const LOC_MODULES = ['acoperire'];

export function requiredContent(root, { published, places, mainThemes = [] }, dirs = ownDirs(root)) {
  const modulesKnown = dirsWith(join(root, 'modules'), 'index.ts');
  const themesKnown = dirsWith(join(root, 'themes'), 'theme.json');
  const stories = new Map(), modules = new Map(), themes = new Map(), fx = new Map(), missing = new Map();
  for (const f of readdirSync(dirs.stories).filter((x) => x.endsWith('.json'))) {
    const s = readJson(join(dirs.stories, f));
    if (!s?.id || !published.includes(s.id)) continue;
    add(stories, s.id, 'published');
    for (const m of keyed(s, /^(modules|everyStep|layer|module)$/)) if (modulesKnown.includes(m)) add(modules, m, `story ${s.id}`);
    for (const t of keyed(s, /theme/i)) if (themesKnown.includes(t)) add(themes, t, `story ${s.id}`);
    for (const k of fxKeys(s)) add(fx, k, `story ${s.id}`);
    // a theme or a module the story asks for by name must be public
    const asked = (o) => [o.theme, ...(Array.isArray(o.modules) ? o.modules : [])].filter((x) => typeof x === 'string');
    for (const x of [s, ...(s.steps ?? [])].flatMap(asked)) if (!themesKnown.includes(x) && !modulesKnown.includes(x)) add(missing, x, `story ${s.id}`);
    for (const k of Object.keys(s.effects ?? {})) add(fx, k, `story ${s.id} (effects)`);
  }
  for (const p of places) {
    const place = readJson(join(dirs.places, p, 'place.json'));
    if (!place) continue;
    if (place.defaultTheme) add(themes, place.defaultTheme, `default theme of ${p}`);
    for (const k of fxKeys(place)) add(fx, k, `place ${p}`);
  }
  // The public repository holds the example's stories only; what all the published stories need (their modules,
  // themes and effects) comes with it in scripts/public-required.json, written by the export (tools/public-export,
  // --mode=d80) from the published stories, so its public build carries what the live public app carries
  const snap = readJson(join(root, 'apps/viewer/scripts/public-required.json'));
  if (snap) {
    for (const m of snap.modules ?? []) if (modulesKnown.includes(m)) add(modules, m, 'the published stories (public-required.json)');
    for (const t of snap.themes ?? []) if (themesKnown.includes(t)) add(themes, t, 'the published stories (public-required.json)');
    for (const k of snap.fx ?? []) add(fx, k, 'the published stories (public-required.json)');
  }
  for (const m of LOC_MODULES) if (modulesKnown.includes(m)) add(modules, m, "the point's own map");
  // The layer panel and the theme picker offer only what the published stories use, plus the three main themes
  // (core/main-themes.ts); a module or theme left out of the build is not offered (availableModules and themeIds read
  // only what the build registered)
  for (const t of mainThemes) if (themesKnown.includes(t)) add(themes, t, 'a main theme (core/main-themes.ts)');
  // a theme needs the one it extends
  for (let grew = true; grew;) {
    grew = false;
    for (const t of [...themes.keys()]) { const e = readJson(join(root, 'themes', t, 'theme.json'))?.extends; if (e && themesKnown.includes(e) && !themes.has(e)) { add(themes, e, `extended by ${t}`); grew = true; } }
  }
  for (const t of themes.keys()) {
    const dir = join(root, 'themes', t);
    for (const k of fxKeys(readJson(join(dir, 'theme.json')) ?? {})) add(fx, k, `theme ${t}`);
    const th = readJson(join(dir, 'theme.json')) ?? {};
    for (const k of Object.keys(th.effects ?? {})) add(fx, k, `theme ${t} (effects)`);
    const pre = join(dir, 'presets');
    if (existsSync(pre)) for (const f of readdirSync(pre).filter((x) => x.endsWith('.json'))) for (const k of fxKeys(readJson(join(pre, f)) ?? {})) add(fx, k, `theme ${t} preset ${f}`);
  }
  // a module needs the modules its files import (modules/miros-flori builds on modules/miros)
  for (let grew = true; grew;) {
    grew = false;
    for (const m of [...modules.keys()]) {
      const dir = join(root, 'modules', m);
      for (const f of readdirSync(dir).filter((x) => /\.tsx?$/.test(x) && !/\.test\./.test(x))) {
        for (const [, other] of readFileSync(join(dir, f), 'utf8').matchAll(/from\s+['"]\.\.\/([a-z0-9-]+)\//g)) {
          if (modulesKnown.includes(other) && !modules.has(other)) { add(modules, other, `imported by modules/${m}`); grew = true; }
        }
      }
    }
  }
  const heldOut = new Map();
  for (const m of [...modules.keys()]) {
    const why = privateOnly(root, m, places, dirs.places);
    if (why) { heldOut.set(m, why); modules.delete(m); }
  }
  return { stories, modules, themes, fx, missing, heldOut, places: new Set(places) };
}

/** The sources a module requires (`requires: [...]` in modules/<id>/index.ts), read from the text. */
export const moduleRequires = (text) => [...(/\brequires:\s*\[([^\]]*)\]/.exec(text)?.[1] ?? '').matchAll(/['"]([\w-]+)['"]/g)].map((m) => m[1]);

/** Why module `id` has nothing public to draw (every source it requires is private in every public place that has
 *  it), or null. A module with no source, or one a public place shows, stays. */
export function privateOnly(root, id, places, placesDir = join(root, 'places')) {
  const f = join(root, 'modules', id, 'index.ts');
  if (!existsSync(f)) return null;
  const req = moduleRequires(readFileSync(f, 'utf8'));
  if (!req.length) return null;
  const seen = [];
  for (const p of places) {
    const src = readJson(join(placesDir, p, 'place.json'))?.sources ?? {};
    for (const r of req) {
      if (!src[r]) continue;
      if (!src[r].private) return null;
      seen.push(`${p}/${r}`);
    }
  }
  return seen.length ? `only private sources: ${seen.join(', ')}` : null;
}

/** The fx keys on by default (core/fx/defaults/<key>.ts without `enabled: false`) or read by fx.ts's own derivations. */
export function fxAlwaysOn(viewerSrc) {
  const dir = join(viewerSrc, 'core', 'fx', 'defaults');
  const fxTs = readFileSync(join(viewerSrc, 'core', 'fx.ts'), 'utf8').split('\n').filter((l) => !/^import /.test(l) && !/^\s+\w+: \w+Defaults\(/.test(l)).join('\n');
  return readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.includes('.test.')).map((f) => f.replace(/\.ts$/, '')).filter((k) => !/enabled:\s*false/.test(readFileSync(join(dir, `${k}.ts`), 'utf8')) || new RegExp(`\\b${k}\\b`).test(fxTs));
}

/**
 * The effect modules map/three-layers/wire-later.ts imports on demand behind an fx key: [{ keys, spec, file }] (file:
 * repository-relative). Pure on the source text (the test).
 */
export function fxImports(source, fromFile) {
  const out = [];
  for (const seg of source.split(/\.then\(\(\)\s*=>/)) {
    const keys = [...new Set([...seg.matchAll(/fxOf\(theme\)(?: as unknown as \{[^}]*\{[^}]*\}[^}]*\}\))?\.(\w+)/g)].map((m) => m[1]))];
    const specs = [...new Set([...seg.matchAll(/import\('([^']+)'\)/g)].map((m) => m[1]))];
    if (keys.length && specs.length) for (const spec of specs) out.push({ keys, spec, file: join(dirname(fromFile), spec) });
  }
  return out;
}

/** The private effects wire-later.ts asks of the registry behind an fx key (`privateModule('<slot>')`,
 *  src/core/private-slots.ts): [{ keys, slot }]. They are never in the public build. Pure on the source text. */
export function fxPrivate(source) {
  const out = [];
  for (const seg of source.split(/\.then\(\(\)\s*=>/)) {
    const keys = [...new Set([...seg.matchAll(/fxOf\(theme\)(?: as unknown as \{[^}]*\{[^}]*\}[^}]*\}\))?\.(\w+)/g)].map((m) => m[1]))];
    const slots = [...new Set([...seg.matchAll(/privateModule\('([^']+)'\)/g)].map((m) => m[1]))];
    if (keys.length && slots.length) for (const slot of slots) out.push({ keys, slot });
  }
  return out;
}

/** The private effects a published story, a public place or a public theme turns on: they would draw nothing in the
 *  public build (the gate fails on each: make the effect public first). */
export function fxPrivateNeeded(root, requiredFx, strip = {}) {
  const wl = 'apps/viewer/src/map/three-layers/wire-later.ts';
  // a slot whose file the allow-list strips by name (public-allow.json `strip`) was decided out of the public
  // build the private registration is not in the public repository: there no private effect exists to check
  const regFile = join(root, 'apps/viewer/src/private-register-map.ts');
  if (!existsSync(regFile)) return [];
  const reg = readFileSync(regFile, 'utf8');
  const fileOf = (slot) => { const m = new RegExp(`\\b${slot}: \\(\\) => import\\('\\./([^']+)'\\)`).exec(reg); return m ? withExt(root, `apps/viewer/src/${m[1]}`) : null; };
  return fxPrivate(readFileSync(join(root, wl), 'utf8')).filter((x) => x.keys.some((k) => requiredFx.has(k)) && !(fileOf(x.slot) in strip));
}

/** The effect modules to stub in the public build: imported only behind fx keys none of which is required. */
export function fxStrip(root, requiredFx) {
  const wl = 'apps/viewer/src/map/three-layers/wire-later.ts';
  const all = fxImports(readFileSync(join(root, wl), 'utf8'), wl);
  // public-allow.json `keepFx`: effects that stay public with no published story naming them (wire-later imports them itself)
  const allowFile = join(root, 'apps/viewer/scripts/public-allow.json');
  const keep = new Set(existsSync(allowFile) ? Object.keys(JSON.parse(readFileSync(allowFile, 'utf8')).keepFx ?? {}).filter((k) => !k.startsWith('_')) : []);
  const need = new Set(all.filter((x) => x.keys.some((k) => requiredFx.has(k) || keep.has(k))).map((x) => x.file));
  const strip = new Map();
  for (const x of all) if (!need.has(x.file)) strip.set(x.file, `fx ${x.keys.join(' / ')}: no published story, public place or public theme names it`);
  return strip;
}

/** The repository file of a source, with its extension (import specs carry none). */
export function withExt(root, rel) {
  for (const e of ['', '.ts', '.tsx', '/index.ts']) if (existsSync(join(root, rel + e)) && !readdirSafe(join(root, rel + e))) return rel + e;
  return null;
}
const readdirSafe = (p) => { try { readdirSync(p); return true; } catch { return false; } };

/**
 * The gate. `list`: { modules: { [repoPath]: { chunks: string[] } }, html: string[], preload: string[] } (the build's
 * module list); ctx: { allow, classOf(path) -> 'core'|'studio'|'decide', required, published, strip: Map path -> why }.
 * Returns the problems, one line each; empty = PASS.
 */
export function gateProblems(list, ctx) {
  const { allow, classOf, required, strip } = ctx;
  const problems = [];
  const mods = Object.keys(list?.modules ?? {});
  // a gate that reads nothing passes nothing
  if (mods.length < 50) problems.push(`the module list holds ${mods.length} modules: the build did not write it (public-allow-plugin.ts), or it is not the app`);
  if (!required?.stories?.size) problems.push('the generated allow-list holds no story: published-stories.json read nothing');
  if (!required?.modules?.size || !required?.themes?.size) problems.push('the generated allow-list holds no module or no theme');
  for (const [x, why] of required?.missing ?? []) problems.push(`a published story asks for a theme or module that is not public (themes/, modules/): ${x} (${[...why].join(', ')})`);
  const repo = mods.filter((m) => !m.startsWith('node_modules/') && !m.includes('/node_modules/') && !m.startsWith('\0') && !m.startsWith('od-public-stub:') && !m.startsWith('virtual:'));
  const where = (m) => ` (in ${(list.modules[m].chunks ?? []).join(', ') || '?'})`;
  const privateDirs = [...Object.keys(allow.privateDirs ?? {}), ...Object.keys(allow.privateContent ?? {}).filter((k) => !k.startsWith('_'))];
  const privateWhy = { ...allow.privateDirs, ...allow.privateContent };
  for (const m of repo) {
    const pending = Object.keys(allow.pendingIn ?? {}).find((d) => !d.startsWith('_') && (m === d || m.startsWith(`${d}/`)));
    const dir = !pending && privateDirs.find((d) => m === d || m.startsWith(`${d}/`));
    if (dir) { problems.push(`private: ${m}${where(m)}: ${privateWhy[dir]}`); continue; }
    const s = /^stories\/(.+)\.json$/.exec(m) ?? /^stories\/thumbs\/(?:steps\/)?([^/.]+)(?:\/[^/]+)?\.(webp|png|jpe?g|avif)$/.exec(m);
    if (s && !required.stories.has(s[1])) problems.push(`story not published: ${m}${where(m)}`);
    if (m.startsWith('stories/') && !s) problems.push(`story file outside stories/<id>.json: ${m}${where(m)}`);
    const md = /^modules\/([^/]+)\//.exec(m);
    if (md && md[1] !== '_shared' && !required.modules.has(md[1])) problems.push(`module not required by the published stories or the public UI: ${m}${where(m)}`);
    const th = /^themes\/([^/]+)\//.exec(m);
    if (th && !required.themes.has(th[1])) problems.push(`theme not required: ${m}${where(m)}`);
    if (strip?.has(m)) problems.push(`stripped module still in the build: ${m}${where(m)}: ${strip.get(m)}`);
    const fl = /^apps\/viewer\/src\/core\/((?:[a-z0-9-]+\/)*[a-z0-9-]+-flag|debug-flags|flags)\.ts$/.exec(m);   // nested too (core/licence/outputs-flag.ts)
    if (fl && !allow.flags?.[`${fl[1]}.ts`]) problems.push(`flag not on the list (scripts/public-allow.json flags): ${m}${where(m)}`);
    const pl = /^places\/([^/]+)\//.exec(m);
    const generated = (s && required.stories.has(s[1])) || (md && required.modules.has(md[1])) || (th && required.themes.has(th[1])) || (pl && required.places?.has(pl[1]));
    const cls = classOf(m);
    if (cls !== 'core' && !pending && !generated && !decidedFor(allow, m, list.env)) problems.push(`classed ${cls} by tools/public-export/rules.json, not decided for free: ${m}${where(m)}`);
  }
  for (const [file, f] of Object.entries(allow.flags ?? {})) {
    if (file.startsWith('_') || f.status !== 'stripped') continue;  // pending-* rows are not forbidden
    for (const p of f.modules ?? []) for (const m of repo.filter((x) => x === p || (p.endsWith('/') && x.startsWith(p)))) problems.push(`flag ${f.flag} is stripped but its module is in the build: ${m}${where(m)}`);
  }
  for (const r of allow.decided?.rows ?? []) for (const f of r.mustShip ?? []) if (!mods.includes(f)) problems.push(`decided free but missing from the build: ${f}`);
  if (!list?.html?.length) problems.push('the module list names no html page: the build did not write them (public-allow-plugin.ts writeBundle)');
  for (const h of list?.html ?? []) if (!allow.htmlEntries?.[h]) problems.push(`html entry not on the list: ${h}`);
  // the html entries seen as modules of the graph too (a page can not hide from the list)
  for (const m of repo) { const h = /^apps\/viewer\/([^/]+\.html)$/.exec(m); if (h && !allow.htmlEntries?.[h[1]]) problems.push(`html entry not on the list: ${h[1]} (a module of ${where(m).trim()})`); }
  return problems;
}

/** The decided row of a file the rules class studio / decide. */
export const decidedFor = (allow, m, env = {}) => (allow.decided?.rows ?? []).find((r) => new RegExp(r.re).test(m) && (!r.when || !!env?.[r.when]));

/** The published story ids and the places of the public build (scripts/public-catalog.ts), as the build reads them. */
export async function publicInputs(root, dirs = ownDirs(root)) {
  const cat = await import(new URL('./public-catalog.ts', import.meta.url).href);
  const published = cat.PUBLISHED.filter((id) => !cat.HELD_STORIES.includes(id));
  const places = [...cat.PUBLIC_PLACES, ...cat.publicZones(dirs.places, dirs.stories)];
  const mt = readFileSync(join(root, 'apps/viewer/src/core/main-themes.ts'), 'utf8');
  const mainThemes = [...mt.matchAll(/\{ cls: '[a-z]+', id: '([a-z0-9-]+)'/g)].map((m) => m[1]);
  return { published, places, mainThemes };
}

export { relative };
