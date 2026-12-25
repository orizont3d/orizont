// Build:films refuses to write through a symbolic link (it would empty another checkout's films). Everything
// is made in a temporary folder; the real public/films is never touched.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filmsBuildProblems } from './build-films-guard.mjs';

const make = () => {
  const root = mkdtempSync(join(tmpdir(), 'films-guard-'));
  const film = join(root, 'films', 'ziua15');
  mkdirSync(join(film, 'node_modules'), { recursive: true });
  mkdirSync(join(root, 'public'), { recursive: true });
  return { root, film, out: join(root, 'public', 'films') };
};

describe('build:films guard', () => {
  it('passes for a real folder, and for an out folder that does not exist yet', () => {
    const { film, out } = make();
    expect(filmsBuildProblems(out, film)).toEqual([]);
    mkdirSync(out);
    expect(filmsBuildProblems(out, film)).toEqual([]);
  });

  it('refuses when public/films is a symbolic link (to a folder that exists, or to nothing)', () => {
    const { root, film, out } = make();
    mkdirSync(join(root, 'other'));
    symlinkSync(join(root, 'other'), out);
    expect(filmsBuildProblems(out, film)[0]).toMatch(/is a symbolic link/);
    const b = make();
    symlinkSync(join(b.root, 'nowhere'), b.out);
    expect(filmsBuildProblems(b.out, b.film)[0]).toMatch(/is a symbolic link/);
  });

  it('refuses when a folder above public/films is a symbolic link', () => {
    const { root, film } = make();
    mkdirSync(join(root, 'elsewhere', 'films'), { recursive: true });
    symlinkSync(join(root, 'elsewhere'), join(root, 'pub2'));
    expect(filmsBuildProblems(join(root, 'pub2', 'films'), film).join('\n')).toMatch(/pub2 is a symbolic link/);
  });

  it('refuses when the film project or its node_modules is missing', () => {
    const { root, out } = make();
    expect(filmsBuildProblems(out, join(root, 'films', 'nope'))[0]).toMatch(/is missing/);
    mkdirSync(join(root, 'films', 'bare'));
    expect(filmsBuildProblems(out, join(root, 'films', 'bare'))[0]).toMatch(/node_modules is missing/);
  });

  it('the command exits 1 on a link and 0 on a real folder', () => {
    const { root, film, out } = make();
    const run = () => spawnSync('node', [join(import.meta.dirname, 'build-films-guard.mjs'), out, film], { encoding: 'utf8' });
    expect(run().status).toBe(0);
    mkdirSync(join(root, 'other'));
    symlinkSync(join(root, 'other'), out);
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^REFUSED/);
  });
});
