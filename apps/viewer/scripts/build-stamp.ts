// The commit the build was made from, baked into every page as <meta name="build">, so the served artefact
// says which code it is ("abc1234", "-dirty" when the tree had uncommitted changes, "unknown" outside git).
import { execSync } from 'node:child_process';
import type { Plugin } from 'vite';

/** The tree the stamp looks at: all of it but the generated bundle report (shell-quoted for execSync). */
export const BUNDLE_REPORT_PATHSPEC = "':(top)'";

export function commitOf(run: (cmd: string) => string = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString()): string {
  try {
    const sha = run('git rev-parse --short HEAD').trim();
    // the bundle report check:public rewrites on every run is not a change to the code, as for the check's own
    // clean-tree test (check-public-pass.mjs headState): a build after a check is not "-dirty" for it
    return run(`git status --porcelain --untracked-files=no -- ${BUNDLE_REPORT_PATHSPEC}`).trim() ? `${sha}-dirty` : sha;
  } catch {
    return 'unknown';
  }
}

export function buildStamp(): Plugin {
  const commit = commitOf();
  return {
    name: 'build-stamp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'build', content: commit }, injectTo: 'head' }],
  };
}
