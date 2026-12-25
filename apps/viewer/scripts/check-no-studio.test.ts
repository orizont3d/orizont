import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error: a plain .mjs script without types
import { assertBuild, findStudio } from './check-no-studio.mjs';

const root = mkdtempSync(join(tmpdir(), 'no studio '));
afterAll(() => rmSync(root, { recursive: true, force: true }));
mkdirSync(join(root, 'a b'));
const script = join(root, 'a b', 'check-no-studio.mjs');
copyFileSync(join(__dirname, 'check-no-studio.mjs'), script);
const make = (name: string, files: Record<string, string>) => {
  const d = join(root, name);
  for (const [f, t] of Object.entries(files)) { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), t); }
  mkdirSync(d, { recursive: true });
  return d;
};
const run = (d: string) => spawnSync(process.execPath, [script, d], { encoding: 'utf8' });

describe('check-no-studio: fails closed', () => {
  it('an empty folder is not "clean": exit 2', () => {
    const d = make('empty', {});
    expect(() => assertBuild(d)).toThrow(/no index\.html/);
    expect(run(d).status).toBe(2);
  });
  it('a missing folder: exit 2', () => { expect(run(join(root, 'nope')).status).toBe(2); });
  it('index.html without a .js: exit 2', () => { expect(run(make('nojs', { 'index.html': '<html>' })).status).toBe(2); });
  it('a .js without index.html: exit 2', () => { expect(run(make('noindex', { 'assets/a.js': '1' })).status).toBe(2); });
  it('a clean build from a path with a space: exit 0', () => {
    const r = run(make('clean', { 'index.html': '<html>', 'assets/a.js': 'console.log(1)' }));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^ok/);
  });
  it('a Theatre signature in .js, .json, .txt or .wasm: exit 1', () => {
    for (const f of ['assets/a.js', 'data/x.json', 'notes.txt', 'assets/m.wasm']) {
      const d = make(`bad-${f.replace(/\W/g, '_')}`, { 'index.html': '<html>', 'assets/ok.js': '1', [f]: 'x @theatre/studio y' });
      expect(findStudio(d)).toHaveLength(1);
      expect(run(d).status).toBe(1);
    }
  });
});
