// node --test tools/monorepo/lock-view.test.mjs   (offline; reads fixtures and the repository's own lock files)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { asView, installCommand, lockFileIn, lockView, LOCK_FILE, normalizeLicense, npmLockView, parsePnpmYaml, pnpmLockView } from './lock-view.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const FIX = join(HERE, 'fixtures', 'lock-view');
const npm = () => lockView(join(FIX, 'npm-lock.fixture.json'), { required: true });
const pnpm = () => lockView(join(FIX, 'pnpm-lock.fixture.yaml'), { required: true });
const keys = (v) => [...new Set(v.production().map((e) => `${e.name}@${e.version}`))].sort();

test('the npm fixture and the pnpm fixture give the same production name@version set', () => {
  assert.deepEqual(keys(npm()), ['@s/b@1.0.0', 'a@1.0.0', 'c@1.0.0', 'd@2.0.0']);
  assert.deepEqual(keys(pnpm()), keys(npm()));
});

test('every name@version of the lock is there in both, and the dev-only ones are the same', () => {
  const all = (v) => [...v.byNameVersion().keys()].sort();
  assert.deepEqual(all(pnpm()), all(npm()));
  const dev = (v) => v.all().filter((e) => e.dev).map((e) => `${e.name}@${e.version}`).sort();
  assert.deepEqual(dev(npm()), ['c@2.0.0', 'e@3.0.0']);
  assert.deepEqual(dev(pnpm()), dev(npm()));
  assert.deepEqual(npm().all().filter((e) => e.optional).map((e) => e.name), ['@s/b']);
  assert.deepEqual(pnpm().all().filter((e) => e.optional).map((e) => e.name), ['@s/b']);
});

test('nested duplicates are counted as the license check counts them: one entry per install path, one key per name@version', () => {
  const v = npm();
  assert.equal(v.production().length, 5, 'c@1.0.0 is installed twice (under a and under d)');
  assert.equal(v.all().length, 7);
  assert.equal(v.byNameVersion().size, 6, '7 entries, 6 distinct name@version');
  assert.deepEqual(v.byNameVersion().get('c@1.0.0').map((e) => e.path), ['node_modules/a/node_modules/c', 'node_modules/d/node_modules/c']);
  // pnpm has one package for the pair
  assert.equal(pnpm().production().length, 4);
  assert.equal(pnpm().byNameVersion().get('c@1.0.0').length, 1);
});

test('devOptional is npm only: production() keeps it, production({ strict }) drops it', () => {
  const v = npmLockView({ packages: { '': {}, 'node_modules/x': { version: '1.0.0', devOptional: true }, 'node_modules/y': { version: '1.0.0', dev: true }, 'node_modules/z': { version: '1.0.0' } } });
  assert.deepEqual(v.production().map((e) => e.name), ['x', 'z']);
  assert.deepEqual(v.production({ strict: true }).map((e) => e.name), ['z']);
});

test('entries: name after the last node_modules, install path, dependencies, license forms, directory', () => {
  const v = npm();
  const c = v.all().find((e) => e.path === 'node_modules/d/node_modules/c');
  assert.equal(c.name, 'c');
  assert.equal(c.dir('/r'), '/r/node_modules/d/node_modules/c');
  assert.deepEqual(v.byName().get('a').deps.sort(), ['@s/b', 'c']);
  assert.deepEqual(pnpm().byName().get('a').deps.sort(), ['@s/b', 'c']);
  assert.equal(pnpm().all().find((e) => e.name === '@s/b').dir('/r'), '/r/node_modules/.pnpm/@s+b@1.0.0/node_modules/@s/b');
  assert.equal(pnpm().all().find((e) => e.name === 'a').license, null, 'pnpm keeps no license in the lock');
  assert.equal(normalizeLicense({ type: 'MIT' }), 'MIT');
  assert.equal(normalizeLicense([{ type: 'MIT' }, { type: 'ISC' }]), 'MIT OR ISC');
  assert.equal(normalizeLicense(' ISC '), 'ISC');
  assert.equal(normalizeLicense(undefined), null);
});

test('a version is only the lock: nothing invented for a package without one', () => {
  assert.equal(npmLockView({ packages: { 'node_modules/n': {} } }).all()[0].version, '');
});

test('pnpm reader: the walk follows peer suffixes and the importer option; unsupported input is refused', () => {
  const text = `lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      ui:
        specifier: ^1.0.0
        version: 1.0.0(react@18.0.0)
  apps/viewer:
    devDependencies:
      tool:
        specifier: ^1.0.0
        version: 1.0.0
packages:
  react@18.0.0:
    resolution: {integrity: sha512-R}
  ui@1.0.0:
    resolution: {integrity: sha512-U}
    peerDependencies:
      react: ^18.0.0
  tool@1.0.0:
    resolution: {integrity: sha512-T}
snapshots:
  react@18.0.0: {}
  ui@1.0.0(react@18.0.0):
    dependencies:
      react: 18.0.0
  tool@1.0.0: {}
`;
  const v = pnpmLockView(text, '.');
  assert.deepEqual(keys(v), ['react@18.0.0', 'ui@1.0.0']);
  assert.equal(v.all().find((e) => e.name === 'ui').path, 'ui@1.0.0');
  assert.deepEqual(keys(pnpmLockView(text, '.', { importer: 'apps/viewer' })), []);
  assert.throws(() => pnpmLockView("lockfileVersion: '6.0'\n", '.'), /v9 expected/);
  assert.throws(() => parsePnpmYaml('a:\n  - x\n'), /lists are not supported/);
});

test('files: a missing lock is an empty view unless required; asView wraps a parsed npm lock and passes a view through', () => {
  assert.deepEqual(lockView(join(FIX, 'nope.json')).all(), []);
  assert.throws(() => lockView(join(FIX, 'nope.json'), { required: true }));
  const v = npm();
  assert.equal(asView(v), v);
  assert.equal(asView({ packages: { '': {}, 'node_modules/q': { version: '1.0.0' } } }).all()[0].name, 'q');
  assert.deepEqual(asView({}).all(), []);
  assert.equal(lockFileIn('apps/viewer'), `apps/viewer/${LOCK_FILE}`);
  assert.equal(lockFileIn('.'), LOCK_FILE);
  assert.deepEqual(installCommand({ offline: true }), ['npm', 'ci', '--offline', '--no-audit', '--no-fund']);
  assert.deepEqual(installCommand({ fresh: true }), ['npm', 'install', '--no-audit', '--no-fund']);
});
