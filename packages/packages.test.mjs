import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fullSpecifiers } from './build-dist.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIRS = ['core', 'data'];
const pkg = Object.fromEntries(DIRS.map((d) => [d, JSON.parse(readFileSync(join(HERE, d, 'package.json'), 'utf8'))]));
const NAME = Object.fromEntries(DIRS.map((d) => [d, pkg[d].name]));
/** Which sibling each package may import. */
const MAY_IMPORT = { core: [], data: ['core'] };

function sources(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.(ts|tsx|mts)$/.test(f) && !f.endsWith('.d.ts')) out.push(p);
  }
  return out;
}
const isTest = (f) => /\.test\.(ts|tsx|mts)$/.test(f);

/** The import specifiers of a source text: static, dynamic, `export from`, and `import('x').T` types. */
export function specifiers(text) {
  const out = [];
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const found = [
    ...code.matchAll(/^\s*(?:import|export)\b[^;'"]*?\bfrom\s*(['"])([^'"\s]+)\1/gm),
    ...code.matchAll(/\bimport\s*\(\s*(['"])([^'"\s]+)\1\s*\)/g),
    ...code.matchAll(/^\s*import\s*(['"])([^'"\s]+)\1/gm),
  ];
  for (const m of found.sort((a, b) => a.index - b.index)) out.push(m[2]);
  return out;
}

/** What a specifier of `file` (in package `dir`) is: 'self', a sibling package dir, 'npm:<name>', 'node', or 'outside:<path>'. */
function kindOf(spec, file, dir) {
  if (spec.startsWith('.')) {
    const target = resolve(dirname(file), spec);
    const rel = relative(join(HERE, dir), target);
    return rel.startsWith('..') ? `outside:${relative(join(HERE, '..'), target)}` : 'self';
  }
  if (spec.startsWith('node:') || builtinModules.includes(spec.split('/')[0])) return 'node';
  for (const d of DIRS) if (spec === NAME[d] || spec.startsWith(`${NAME[d]}/`)) return d === dir ? 'self' : d;
  const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
  return `npm:${name}`;
}

/** Names the app or the private code uses for themselves: a package never imports one. */
const FORBIDDEN_NPM = /^npm:(@orizont3d\/(viewer|modules|themes|schemas)$|app$)/;

test('a package imports nothing of the viewer or of any folder outside packages/ (tests included)', () => {
  const bad = [];
  for (const dir of DIRS) {
    for (const f of sources(join(HERE, dir, 'src'))) {
      for (const s of specifiers(readFileSync(f, 'utf8'))) {
        const k = kindOf(s, f, dir);
        if (k.startsWith('outside:') || FORBIDDEN_NPM.test(k) || (DIRS.includes(k) && !MAY_IMPORT[dir].includes(k))) bad.push(`${relative(HERE, f)} -> ${s} (${k})`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('the boundary check sees a reach into the viewer, an alias of the app and core -> data', () => {
  const f = join(HERE, 'core/src/x.ts');
  assert.equal(kindOf('../../../apps/viewer/src/core/stories', f, 'core'), 'outside:apps/viewer/src/core/stories');
  assert.equal(kindOf('./project/model', f, 'core'), 'self');
  assert.match(kindOf('@orizont3d/viewer/core/fx', f, 'core'), FORBIDDEN_NPM);
  assert.equal(kindOf(`${NAME.data}/manifest`, f, 'core'), 'data');
  assert.equal(kindOf('node:fs', f, 'core'), 'node');
  assert.deepEqual(specifiers("import a from './a';\n// import b from './b';\nexport { c } from \"../c\";\ntype L = import('./limits').Limits;\nimport './side';"), ['./a', '../c', './limits', './side']);
});

test('the two packages are released together: one version, one license, the public repository', () => {
  assert.equal(pkg.core.version, pkg.data.version);
  assert.match(pkg.core.version, /^\d+\.\d+\.\d+$/);
  for (const d of DIRS) {
    const p = pkg[d];
    assert.equal(p.license, 'Apache-2.0', d);
    assert.equal(p.type, 'module', d);
    assert.equal(p.sideEffects, false, d);
    assert.deepEqual(p.repository, { type: 'git', url: 'git+https://github.com/orizont3d/orizont.git', directory: `packages/${d}` }, d);
    assert.deepEqual(p.files, ['dist', 'README.md', 'LICENSE', 'NOTICE'], d);
    for (const f of ['README.md', 'LICENSE', 'NOTICE', 'tsconfig.build.json']) assert.ok(existsSync(join(HERE, d, f)), `${d}/${f}`);
  }
  assert.equal(pkg.data.dependencies[NAME.core], pkg.core.version, 'data depends on the same version of core');
});

test('every exports entry names a built file whose source exists, with its types', () => {
  for (const d of DIRS) {
    for (const [key, target] of Object.entries(pkg[d].exports)) {
      if (key === './package.json') { assert.equal(target, './package.json'); continue; }
      const sub = key.slice(2);
      assert.deepEqual(target, { types: `./dist/${sub}.d.ts`, default: `./dist/${sub}.js` }, `${d} ${key}`);
      assert.ok(existsSync(join(HERE, d, 'src', `${sub}.ts`)) || existsSync(join(HERE, d, 'src', `${sub}.tsx`)), `${d}: no source for ${key}`);
    }
  }
});

test('every package name import of a package file is an exports entry (the built files resolve each other)', () => {
  const missing = [];
  for (const dir of DIRS) {
    for (const f of sources(join(HERE, dir, 'src')).filter((x) => !isTest(x))) {
      for (const s of specifiers(readFileSync(f, 'utf8'))) {
        for (const d of DIRS) if (s.startsWith(`${NAME[d]}/`) && !(`./${s.slice(NAME[d].length + 1)}` in pkg[d].exports)) missing.push(`${relative(HERE, f)} -> ${s}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('a peer dependency only for an npm package the sources import, and every imported one declared', () => {
  for (const dir of DIRS) {
    const used = new Set();
    for (const f of sources(join(HERE, dir, 'src')).filter((x) => !isTest(x))) {
      for (const s of specifiers(readFileSync(f, 'utf8'))) { const k = kindOf(s, f, dir); if (k.startsWith('npm:')) used.add(k.slice(4)); }
    }
    const declared = { ...pkg[dir].dependencies, ...pkg[dir].peerDependencies };
    // A types-only import (`geojson`) is declared by its @types package.
    for (const u of used) assert.ok(u in declared || `@types/${u}` in declared, `${dir} imports ${u} but does not declare it`);
    for (const p of Object.keys(pkg[dir].peerDependencies ?? {})) assert.ok(used.has(p) || used.has(p.replace(/^@types\//, '')), `${dir}: peer ${p} is imported by no source`);
    for (const heavy of ['maplibre-gl', 'three']) assert.equal(heavy in declared, used.has(heavy), `${dir}: ${heavy} declared only when imported`);
  }
});

test('the build writes relative specifiers in full and fails on one it cannot find', () => {
  const files = new Set(['/p/dist/a.js', '/p/dist/parse/index.js', '/p/dist/a.d.ts', '/p/dist/parse/index.d.ts']);
  const exists = (p) => files.has(p);
  assert.equal(fullSpecifiers("import { x } from './a';\nexport * from './parse';\nimport y from 'react';\nconst z = import('./a');", '/p/dist/b.js', exists),
    "import { x } from './a.js';\nexport * from './parse/index.js';\nimport y from 'react';\nconst z = import('./a.js');");
  assert.equal(fullSpecifiers("import type { T } from './a';\ntype L = import(\"./parse\").L;", '/p/dist/b.d.ts', exists), "import type { T } from './a.js';\ntype L = import(\"./parse/index.js\").L;");
  assert.equal(fullSpecifiers("import { x } from './a.js';", '/p/dist/b.js', exists), "import { x } from './a.js';");
  assert.throws(() => fullSpecifiers("import { x } from './gone';", '/p/dist/b.js', exists), /matches no emitted file/);
});
