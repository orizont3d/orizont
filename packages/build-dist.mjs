// Builds one workspace package into its dist/ folder for the npm tarball (0.1.0): the JavaScript and the .d.ts
// files of src/ (tests left out), by the package's tsconfig.build.json. The app never reads dist/: it reads the sources
// through its aliases (apps/viewer/scripts/workspace-alias.ts, the tsconfig paths), so this changes nothing for it.
//   node ../build-dist.mjs            from packages/<name>/ (the package's `build` and `prepack` scripts)
//   node packages/build-dist.mjs packages/data
// The sources import each other without an extension (`./model`), which a bundler resolves and Node's ESM loader does
// not. After tsc, every relative specifier of dist/ is written in full (`./model.js`, `./parse/index.js`), so the
// package also loads in Node; a specifier that matches no emitted file fails the build. The imports of a sibling
// package (`@orizont3d/core/lang`) stay as they are: the sibling's `exports` map names the file.
// A package that depends on a sibling (data on core) builds the sibling first when its dist/ is missing.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** The packages have no node_modules of their own: TypeScript is the app's. */
const TSC = resolve(HERE, '../apps/viewer/node_modules/typescript/bin/tsc');

/** Every specifier of a JS or .d.ts text that may name a file: `from '...'`, `import '...'`, `import('...')`. */
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\2/g;

/** The text with each relative specifier written in full against the emitted files; throws on one that matches none.
 *  `exists(path)` is a function of an absolute path (a parameter for the test). */
export function fullSpecifiers(text, file, exists = existsSync) {
  return text.replace(SPECIFIER, (all, head, quote, spec) => {
    if (!spec.startsWith('./') && !spec.startsWith('../')) return all;
    if (/\.(m?js|json)$/.test(spec)) return all;
    const base = resolve(dirname(file), spec);
    const isDts = file.endsWith('.d.ts');
    const asFile = isDts ? `${base}.d.ts` : `${base}.js`;
    const asIndex = isDts ? join(base, 'index.d.ts') : join(base, 'index.js');
    if (exists(asFile)) return `${head}${quote}${spec}.js${quote}`;
    if (exists(asIndex)) return `${head}${quote}${spec}/index.js${quote}`;
    throw new Error(`${file}: the import "${spec}" matches no emitted file`);
  });
}

function filesOf(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...filesOf(p));
    else if (/\.(js|d\.ts)$/.test(f)) out.push(p);
  }
  return out;
}

/** The sibling packages (same parent folder) a package depends on, by name. */
function siblingDeps(pkgDir) {
  const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const names = Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies });
  const parent = dirname(pkgDir);
  return readdirSync(parent).map((d) => join(parent, d)).filter((d) => d !== pkgDir && existsSync(join(d, 'package.json')) && existsSync(join(d, 'tsconfig.build.json')) && names.includes(JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).name));
}

export function build(pkgDir) {
  for (const dep of siblingDeps(pkgDir)) if (!existsSync(join(dep, 'dist'))) build(dep);
  const dist = join(pkgDir, 'dist');
  rmSync(dist, { recursive: true, force: true });
  if (!existsSync(TSC)) throw new Error(`TypeScript not found at ${TSC}: run npm install in apps/viewer first`);
  execFileSync(process.execPath, [TSC, '-p', join(pkgDir, 'tsconfig.build.json')], { stdio: 'inherit' });
  const files = filesOf(dist);
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    const out = fullSpecifiers(text, f);
    if (out !== text) writeFileSync(f, out);
  }
  console.log(`${pkgDir}: dist/ built (${files.length} files)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build(resolve(process.argv[2] ?? process.cwd()));
