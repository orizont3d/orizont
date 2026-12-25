// The browser checks of the public flow (npm run e2e, after `vite build`): axe at WCAG 2.2 AA on every view of the
// simple interface, ?embed=1 inside a real iframe from another origin, and the data budget of the first map view.
// Playwright is the CI's test runner only (no screenshots are kept: `screenshot: 'off'`, no trace, no video).
// The servers are its own (e2e/serve.mjs), on ports nothing else uses (5460 / 5461), started and stopped by the run.
import { defineConfig } from 'playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const app = resolve(import.meta.dirname, '..');
const APP_PORT = Number(process.env.E2E_APP_PORT || 5460);
// The embed host page is not in every checkout; its server starts only where the page is.
const HAS_HOST = existsSync(resolve(app, 'tests', 'embed-host.html'));
const HOST_PORT = Number(process.env.E2E_HOST_PORT || 5461);

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.e2e\.mjs$/,
  globalSetup: './global-setup.mjs',
  outputDir: './.out/test-results',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 180000,
  reporter: [['list']],
  use: {
    viewport: { width: 1440, height: 900 },
    screenshot: 'off',
    trace: 'off',
    video: 'off',
    serviceWorkers: 'block',
    locale: 'en-US',
    // WebGL on the CPU (SwiftShader), as scripts/stand-in-browser.mjs: no GPU in CI or in these runs.
    // E2E_CHROMIUM: a Chromium already on the machine when it is not the one this Playwright version pins (local runs).
    launchOptions: { ...(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: [
    { command: `node e2e/serve.mjs app ${APP_PORT}`, cwd: app, url: `http://127.0.0.1:${APP_PORT}/`, reuseExistingServer: false, timeout: 60000, stdout: 'ignore' },
    ...(HAS_HOST ? [{ command: `node e2e/serve.mjs host ${HOST_PORT}`, cwd: app, url: `http://127.0.0.1:${HOST_PORT}/`, reuseExistingServer: false, timeout: 30000, stdout: 'ignore' }] : []),
  ],
});
