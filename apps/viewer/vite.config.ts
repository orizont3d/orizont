import { defineConfig, type PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import { serveData } from './scripts/serve-data.ts';
import { thirdPartyLicenses } from './scripts/third-party-licenses.ts';
import { dayAddresses } from './scripts/day-addresses.ts';
import { securityHeaders } from './scripts/headers.ts';
import { basemapMirrorRegistry } from './scripts/basemap-mirror-plugin.ts';
import { seoApp } from './scripts/seo-app.ts';
import { buildStamp } from './scripts/build-stamp.ts';
import { debugSink } from './scripts/debug-sink.ts';
import { WORKSPACE_ALIAS, appPackages } from './scripts/workspace-alias.ts';
import { publicCatalog } from './scripts/public-catalog.ts';
import { publicContent } from './scripts/public-content.ts';
import { publicStoryCut } from './scripts/public-story-cut.ts';
import { publicAssetsPrune } from './scripts/public-assets-prune.ts';
import { publicCssComments } from './scripts/public-css-comments.ts';
import { publicAllow } from './scripts/public-allow-plugin.ts';
import { privateSlots } from './scripts/private-slots-plugin.ts';
import { storyDecisionsPlugin } from './scripts/story-decisions-plugin.ts';
import { customMedia } from './scripts/custom-media.ts';
import { sceneContent } from './scripts/scene-content.ts';
import { storyPageFiles } from './scripts/story-page-files.ts';
import { resolve } from 'node:path';

const DEMO = process.env.VITE_DEMO === '1';
const PUBLIC = process.env.VITE_PUBLIC === '1';
// Every folder the plugins read is named from this file, not from the folder the command runs in.
const at = (path: string) => resolve(import.meta.dirname, path);
const privatePlugins: PluginOption[] = [];

export default defineConfig({
  base: './',
  // The story-step probe of the automatic step test (src/app/step-probe.ts, scripts/check-povesti.mjs): only with
  // OD_STEP_STATE=1; false in every other build, which drops the probe as dead code (the public dist is unchanged).
  // __OWN_DEM__: the story scene's own relief archive (packages/story-scene/src/scene/dem.ts, the examples' file as is):
  // none in the app (an empty name turns it off), as the examples' scene build without TERRAIN_PMTILES.
  define: { __OD_STEP_STATE__: JSON.stringify(process.env.OD_STEP_STATE === '1'), __OWN_DEM__: JSON.stringify('') },
  // privateSlots: `virtual:od-private` is the private pieces' registration and `virtual:od-private-core` its part for
  // Core, or both an empty module with VITE_PUBLIC=1 (the build and the dev server alike): the public app then has
  // none of them. customMedia: the stylesheets' breakpoint names (`@media (--md-down)`) written out from
  // src/core/breakpoints.ts.
  plugins: [customMedia(), sceneContent(), storyPageFiles(at('../../places')), react(), privateSlots(null), appPackages(), serveData(at('../../data')), thirdPartyLicenses(), dayAddresses(at('../../stories')), storyDecisionsPlugin(at('../..')), seoApp(at('../../stories'), undefined, at('public'), at('../../docs/catalog.csv')), securityHeaders(), basemapMirrorRegistry(), buildStamp(), debugSink(at('debug')), ...privatePlugins, ...(PUBLIC ? [publicAllow(at('../..')), publicCatalog(at('../../places'), at('../../stories')), publicContent(at('../..')), publicStoryCut(at('../..')), publicCssComments(), publicAssetsPrune()] : [])],
  // The question service (GraphQL) runs beside the app; the dev server passes /graphql on to it.
  server: { fs: { allow: [at('../..')] }, proxy: { '/graphql': 'http://127.0.0.1:8787' } },
  // MapLibre 6 loads its worker as a separate file next to the library; pre-bundling would lose it.
  // (two copies of React / three.js after a fresh cache once left the end card's globe never ready in the export): the
  // libraries the lazy parts load (the start globe's three.js, its effects and controls) are pre-bundled at start, not
  // found mid-run, and each resolved to one copy.
  optimizeDeps: { exclude: ['maplibre-gl'], include: ['react', 'react-dom', 'react-dom/client', 'three', 'postprocessing', 'three-stdlib'] },
  // The workspace packages (`@orizont3d/core/...`, `@orizont3d/data/...`) are read from their sources through an alias (scripts/workspace-alias.ts).
  resolve: { alias: WORKSPACE_ALIAS, dedupe: ['react', 'react-dom', 'three'] },
  // "How it is made" is a page of its own: its script is not in the app's entry. The demo build
  // leaves "How it is made" out (it names the product). The public build carries only the pages of
  // scripts/public-allow.json `htmlEntries`.
  build: { sourcemap: false, rollupOptions: { input: DEMO ? { index: 'index.html' } : PUBLIC ? { index: 'index.html', about: 'about.html' } : { index: 'index.html', about: 'about.html' } } },
});
