// The tests run on the app's Vite config, with the content chunk loaded first: the themes and the stories load as a
// chunk of their own (core/load-content.ts), so every test file starts by filling them (src/test-setup.ts).
import { relative } from 'node:path';
import { configDefaults, defineConfig, mergeConfig, type ViteUserConfig } from 'vitest/config';
import { createViewerConfig, type ViewerConfigOptions } from './scripts/viewer-config.ts';

// The tests of the workspace packages (packages/*/src) run in this suite: a package has no node_modules of its own,
// so the npm packages its tests import (vitest, ajv) are resolved from here, like every other dependency of the app.
const PACKAGE_TESTS = '../../packages/*/src/**/*.{test,spec}.?(c|m)[jt]s?(x)';

export interface VitestConfigOptions extends ViewerConfigOptions {
  /** Test files of an app built on the viewer: globs, absolute or from the viewer's folder. */
  extraTests?: string[];
  /** Files `extraTests` matches that are not vitest's. */
  skipTests?: string[];
  /** false: only `extraTests`, not the viewer's own tests. */
  ownTests?: boolean;
}

export function createVitestConfig({ extraTests = [], skipTests = [], ownTests = true, ...viewer }: VitestConfigOptions = {}): ViteUserConfig {
  const glob = (g: string) => (g.startsWith('/') ? relative(import.meta.dirname, g) : g);
  return mergeConfig(createViewerConfig(viewer), defineConfig({
    resolve: { dedupe: ['vitest', 'ajv', 'ajv-formats'] },
    test: { setupFiles: ['./src/test-setup.ts'], include: [...(ownTests ? [...configDefaults.include, PACKAGE_TESTS] : []), ...extraTests.map(glob)], exclude: [...configDefaults.exclude, ...skipTests.map(glob)] },
  }));
}

export default createVitestConfig();
