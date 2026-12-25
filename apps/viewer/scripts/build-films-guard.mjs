// The guard in front of `build:films`. That build writes into public/films with --emptyOutDir, so when public/films
// (or a folder above it) is a symbolic link it empties a folder of ANOTHER checkout. The guard refuses then, and when
// the film project is missing or has no node_modules (the build would fail half way, after the folder is emptied).
// node scripts/build-films-guard.mjs [outDir] [filmDir] defaults: public/films and ../../films/ziua15 Exit 0: go
// ahead. Exit 1: a line says why.
import { existsSync, lstatSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Reasons not to build, [] when the build may go ahead. Pure over the file system paths it is given. */
export function filmsBuildProblems(outDir, filmDir) {
  const problems = [];
  const out = resolve(outDir);
  // the folder itself, then every folder above it that exists: a link anywhere on the way sends the write elsewhere
  let p = out;
  while (p !== dirname(p)) {
    if (existsSync(p) || isLink(p)) {
      if (isLink(p)) problems.push(`${p} is a symbolic link: the build empties its target (another checkout's films). Replace it by a real folder or build without build:films`);
      else if (realpathSync(p) !== p && p === out) problems.push(`${p} resolves to ${realpathSync(p)}: the build would write there`);
    }
    p = dirname(p);
  }
  const film = resolve(filmDir);
  if (!existsSync(film)) problems.push(`${film} is missing: there is nothing to build the films from`);
  else if (!existsSync(join(film, 'node_modules'))) problems.push(`${film}/node_modules is missing: run npm install there first (the build would fail after the folder is emptied)`);
  return problems;
}

function isLink(p) { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } }

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = resolve(import.meta.dirname, '..');
  const problems = filmsBuildProblems(process.argv[2] ?? join(root, 'public/films'), process.argv[3] ?? resolve(root, '../../films/ziua15'));
  if (problems.length) { for (const m of problems) console.log(`REFUSED  build:films: ${m}`); process.exit(1); }
  console.log('OK  build:films guard: public/films is a real folder and the film project is installed');
}
