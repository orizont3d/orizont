// The tests run on the app's Vite config, with the content chunk loaded first: the themes and the stories load as a
// chunk of their own (core/load-content.ts), so every test file starts by filling them (src/test-setup.ts).
import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// The tests of the workspace packages (packages/*/src) run in this suite: a package has no node_modules of its own,
// so the npm packages its tests import (vitest, ajv) are resolved from here, like every other dependency of the app.
const PACKAGE_TESTS = '../../packages/*/src/**/*.{test,spec}.?(c|m)[jt]s?(x)';
// The private modules and themes keep their own tests beside them. The parked tools too.
const PRIVATE_TESTS: string[] = [];

// The clip gate's tests are node:test files (`node --test apps/viewer/scripts/clip-poarta.test.mjs`, about 45 s, with
// ffmpeg); vitest finds no suite in them and would count the file as failed.
const NODE_TESTS = ['scripts/clip-poarta.test.mjs'];

export default mergeConfig(viteConfig, defineConfig({
  resolve: { dedupe: ['vitest', 'ajv', 'ajv-formats'] },
  test: { setupFiles: ['./src/test-setup.ts'], include: [...configDefaults.include, PACKAGE_TESTS, ...PRIVATE_TESTS], exclude: [...configDefaults.exclude, ...NODE_TESTS] },
}));
