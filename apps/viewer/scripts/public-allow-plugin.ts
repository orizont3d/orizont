// The public build (VITE_PUBLIC=1 vite build) cut to its allow-list at BUILD time, not by an `if` at run time; the
// list is scripts/public-allow.json, the content part is generated (scripts/public-allow.mjs requiredContent):
//   - a module of `strip` (and an effect module no published story or public theme needs, fxStrip) resolves to an
//     inert stub: every export a function that draws nothing and returns null, so a lazy panel renders nothing and its
//     code is not in the bundle; a stub reached by a STATIC import of a live module fails the build (it would change
//     what runs);
//   - a module of `replace` resolves to its public twin (a small file beside it);
//   - the modules no published story and no public screen needs are left out of the content globs;
//   - the build writes its module list beside its folder (dist-public.modules.json, never shipped), which
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { contentDirs, contentPath, type ContentDirs } from './content-roots.ts';
import { fxAlwaysOn, fxStrip, listFileOf, loadAllow, publicInputs, requiredContent, withExt } from './public-allow.mjs';

const STUB = '\0od-public-stub:';
const stem = (p: string) => basename(p).replace(/\.(tsx?|mjs|js)$/, '');

/** The export names of a source file, read from its text (types left out). Pure, for the test. */
export function exportNames(code: string): string[] {
  const names = new Set<string>();
  for (const m of code.matchAll(/^export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of code.matchAll(/^export\s+(?:const|let|var)\s+\{([^}]*)\}/gm)) for (const n of m[1].split(',')) { const x = n.split(':').pop()!.trim(); if (x) names.add(x); }
  for (const m of code.matchAll(/^export\s+\{([^}]*)\}(?!\s*from)/gm)) for (const n of m[1].split(',')) { if (/^\s*type\s/.test(n)) continue; const x = n.split(/\s+as\s+/).pop()!.trim(); if (x && x !== 'default') names.add(x); }
  for (const m of code.matchAll(/^export\s+\{([^}]*)\}\s*from/gm)) for (const n of m[1].split(',')) { if (/^\s*type\s/.test(n)) continue; const x = n.split(/\s+as\s+/).pop()!.trim(); if (x && x !== 'default') names.add(x); }
  return [...names].sort();
}
/** The inert stub of a module with these exports (and a default). */
export function stubCode(names: string[], why: string): string {
  const fn = 'function () { return null; }';
  return `// public build: stubbed (scripts/public-allow.json): ${why.replace(/\n/g, ' ')}\n${names.map((n) => `export const ${n} = ${fn};`).join('\n')}\nexport default ${fn};\n`;
}

/** `dirs`: the folders the stories and the places are read from. */
export function publicAllow(root: string, dirs: ContentDirs = contentDirs(root)): Plugin {
  const allow = loadAllow();
  let outDir = '';
  let strip = new Map<string, string>();
  const replace = new Map<string, string>(Object.entries(allow.replace ?? {}).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, (v as { with: string }).with]));
  let stems = new Set<string>();
  let requiredModules: string[] = [];
  let requiredThemes: string[] = [];
  let moduleFolders = 0;
  const staticStubs: string[] = [];
  return {
    name: 'od-public-allow',
    enforce: 'pre',
    apply: (_c, env) => env.command === 'build' && process.env.VITE_PUBLIC === '1',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    async buildStart() {
      const inputs = await publicInputs(root, dirs);
      const req = requiredContent(root, inputs, dirs);
      for (const k of fxAlwaysOn(join(root, 'apps/viewer/src'))) if (!req.fx.has(k)) req.fx.set(k, new Set(['on by default']));
      strip = new Map(Object.entries(allow.strip ?? {}).filter(([k]) => !k.startsWith('_')) as [string, string][]);
      // The account menu only in a build with VITE_ACCOUNTS_URL; without it, a stub
      for (const [f, r] of Object.entries((allow.stripUnless ?? {}) as Record<string, { env: string; why: string }>)) if (!f.startsWith('_') && !process.env[r.env]) strip.set(f, r.why);
      for (const [file, why] of fxStrip(root, req.fx)) { const f = withExt(root, file); if (f) strip.set(f, why); }
      stems = new Set([...strip.keys(), ...replace.keys()].map(stem));
      requiredModules = [...req.modules.keys()];
      requiredThemes = [...req.themes.keys()];
      moduleFolders = readdirSync(join(root, 'modules')).filter((d) => existsSync(join(root, 'modules', d, 'index.ts'))).length;
    },
    async resolveId(source, importer, options) {
      if (!importer || source.startsWith('\0') || !stems.has(stem(source))) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!r) return null;
      const rel = relative(root, r.id.split('?')[0]);
      if (replace.has(rel)) return resolve(root, replace.get(rel)!);
      if (!strip.has(rel)) return null;
      // a stub behind a static import of a live module would change what runs: only on-demand imports are stubbed
      {
        const imp = relative(root, importer.split('?')[0]);
        if (!strip.has(imp) && !replace.has(imp) && staticImport(readSafe(importer.split('?')[0]), source)) staticStubs.push(`${imp} -> ${rel}`);
      }
      return STUB + rel;
    },
    load(id) {
      if (!id.startsWith(STUB)) return null;
      const rel = id.slice(STUB.length);
      return stubCode(exportNames(readFileSync(join(root, rel), 'utf8')), strip.get(rel) ?? 'stripped');
    },
    transform(code, id) {
      const path = id.split('?')[0];
      // the modules no published story and no public screen needs: out of the content globs
      if (path.endsWith('/src/core/content.ts')) {
        const known = readdirSync(join(root, 'modules')).filter((d) => existsSync(join(root, 'modules', d, 'index.ts')));
        const off = known.filter((m) => !requiredModules.includes(m) && m !== '_shared');
        const themesOff = readdirSync(join(root, 'themes')).filter((d) => existsSync(join(root, 'themes', d, 'theme.json')) && !requiredThemes.includes(d));
        const out = withoutContent(code, off, themesOff);
        return out === code ? null : { code: out, map: null };
      }
      // the about page shows how many modules there are: the same number, without loading them all
      if (path.endsWith('/src/about/main.ts')) {
        const out = code.replace("Object.keys(import.meta.glob('../../../../modules/*/index.ts')).length", String(moduleFolders));
        return out === code ? null : { code: out, map: null };
      }
      return null;
    },
    buildEnd(error) {
      if (!error && staticStubs.length) this.error(`public allow-list: a stub behind a static import of a live module (it would change what runs):\n  ${staticStubs.join('\n  ')}`);
    },
    // writeBundle, not generateBundle: the html pages are emitted late (vite:build-html), they are all here now
    writeBundle(_o, bundle) {
      const modules: Record<string, { chunks: string[] }> = {};
      const html: string[] = [];
      for (const c of Object.values(bundle)) {
        if (c.type === 'asset') { if (c.fileName.endsWith('.html') && !c.fileName.includes('/')) html.push(c.fileName); continue; }
        for (const id of Object.keys(c.modules)) {
          // the bundler's own runtime (\0vite/preload-helper, \0rolldown/runtime, __vite-browser-external) is not a file of the repo
          const key = id.startsWith(STUB) ? `od-public-stub:${id.slice(STUB.length)}` : id.startsWith('\0') || !isAbsolute(id) ? `virtual:${id.replace(/^\0/, '')}` : contentPath(dirs, id.split('?')[0]) ?? relative(root, id.split('?')[0]);
          (modules[key] ??= { chunks: [] }).chunks.push(c.fileName);
        }
      }
      writeFileSync(listFileOf(outDir), `${JSON.stringify({ builtAt: new Date().toISOString(), env: { VITE_ACCOUNTS_URL: !!process.env.VITE_ACCOUNTS_URL }, html: html.sort(), stripped: Object.fromEntries(strip), modules }, null, 1)}\n`);
    },
  };
}

/** content.ts with its module and theme globs extended by the negative patterns of the left-out folders. Pure (for the
 *  test). A glob's type argument nests one level at most (`<Partial<Theme> & { id: string }>`) and holds no `<` of its
 *  own outside a nested pair, which keeps the match linear on any text. */
export function withoutContent(code: string, modulesOff: string[], themesOff: string[]): string {
  // Only the folder wildcard (the first `*`) takes a name: `themes/*/presets/*.json` -> `!themes/<id>/presets/*.json`.
  const neg = (p: string, ids: string[]) => { const at = p.indexOf('*'); return JSON.stringify([p, ...ids.map((m) => `!${p.slice(0, at)}${m}${p.slice(at + 1)}`)]); };
  return code
    .replace(/import\.meta\.glob(<[^<>(]*(?:<[^<>]*>[^<>(]*)*>)?\('(\.\.\/\.\.\/\.\.\/\.\.\/modules\/\*\/(?:index|checks)\.ts)'/g, (_w, g: string | undefined, p: string) => `import.meta.glob${g ?? ''}(${neg(p, modulesOff)}`)
    .replace(/import\.meta\.glob(<[^<>(]*(?:<[^<>]*>[^<>(]*)*>)?\('(\.\.\/\.\.\/\.\.\/\.\.\/themes\/\*\/(?:theme\.json|presets\/\*\.json))'/g, (_w, g: string | undefined, p: string) => `import.meta.glob${g ?? ''}(${neg(p, themesOff)}`);
}

const readSafe = (p: string) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
/** Whether `code` imports `spec` statically (a value import; `import type` and `import('...')` are not). Pure. */
export function staticImport(code: string, spec: string): boolean {
  const q = spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^\\s*(import|export)\\s+(?!type\\s)[^;]*?from\\s+['"]${q}['"]`, 'm').test(code) || new RegExp(`^\\s*import\\s+['"]${q}['"]`, 'm').test(code);
}
export { dirname };
