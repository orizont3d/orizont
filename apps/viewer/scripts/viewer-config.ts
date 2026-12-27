// The viewer's Vite config as a function. Called with nothing it is this repository's own build (vite.config.ts). An app
// built on the viewer calls it from its own config file and names, by absolute path, what it adds: the registration of
// its pieces (src/core/private-slots.ts), its plugins, packages, content folders and pages. A path that does not exist
// stops the build. The result is a plain object: the app spreads it and sets its own `build.outDir`, `cacheDir`, `envDir`.
// Examples: docs/EXTENDING.md.
import { existsSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { PluginOption, UserConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { serveData } from './serve-data.ts';
import { thirdPartyLicenses } from './third-party-licenses.ts';
import { dayAddresses } from './day-addresses.ts';
import { securityHeaders } from './headers.ts';
import { basemapMirrorRegistry } from './basemap-mirror-plugin.ts';
import { seoApp } from './seo-app.ts';
import { buildStamp } from './build-stamp.ts';
import { debugSink } from './debug-sink.ts';
import { appPackages, workspaceAlias } from './workspace-alias.ts';
import { publicCatalog } from './public-catalog.ts';
import { publicContent } from './public-content.ts';
import { publicStoryCut } from './public-story-cut.ts';
import { publicAssetsPrune } from './public-assets-prune.ts';
import { publicCssComments } from './public-css-comments.ts';
import { publicAllow } from './public-allow-plugin.ts';
import { privateSlots, type PrivateFiles } from './private-slots-plugin.ts';
import { storyDecisionsPlugin } from './story-decisions-plugin.ts';
import { customMedia } from './custom-media.ts';
import { sceneContent } from './scene-content.ts';
import { storyPageFiles } from './story-page-files.ts';
import { contentDirs, contentRootsPlugin, type ContentRoots } from './content-roots.ts';
import { htmlEntries, htmlInputs, type HtmlEntries } from './html-entries.ts';

export interface ViewerConfigOptions {
  /** The files that register the added pieces: `full` for the app and its tests, `core` for a page built on Core. Never
   *  read with VITE_PUBLIC=1. */
  privateRegister?: PrivateFiles;
  /** More plugins, after the viewer's own. Also in a build with VITE_PUBLIC=1. */
  extraPlugins?: PluginOption[];
  /** Import names of the app's own folders: `{ '@app/tools': '/abs/tools' }`. */
  extraPackages?: Record<string, string>;
  /** Folders outside this repository whose files are part of the build: the dev server may read them, and an npm package
   *  they import is the viewer's copy. The folders of `privateRegister` and `extraPackages` are added by themselves. */
  extraDirs?: string[];
  /** Folders read in place of this repository's own content. */
  contentRoots?: ContentRoots;
  /** The edits the public form of the stories takes (scripts/public-story-cut.ts readCutConfig). */
  storyEdits?: string;
  /** The layer catalog the Dataset entries of the about page are read from (a CSV). */
  catalog?: string;
  /** More html pages: name -> file. Not in a build with VITE_PUBLIC=1 or VITE_DEMO=1. */
  htmlEntries?: HtmlEntries;
}

// Every folder is named from this file, not from the folder the command runs in.
const VIEWER = resolve(import.meta.dirname, '..');
const at = (path: string) => resolve(VIEWER, path);

/** The real path of an option's file or folder; one that is not there is an error, never an empty default. */
function real(option: string, path: string): string {
  if (!existsSync(path)) throw new Error(`createViewerConfig: ${option} is not there: ${path}`);
  return realpathSync(path);
}
const realAll = <T extends object>(option: string, paths: T): T => Object.fromEntries(Object.entries(paths).flatMap(([k, p]) => (p ? [[k, real(`${option}.${k}`, p as string)]] : []))) as T;

export function createViewerConfig(options: ViewerConfigOptions = {}): UserConfig {
  const DEMO = process.env.VITE_DEMO === '1';
  const PUBLIC = process.env.VITE_PUBLIC === '1';
  const root = at('../..');
  const register = options.privateRegister ? realAll('privateRegister', options.privateRegister) : null;
  const packages = realAll('extraPackages', options.extraPackages ?? {});
  const roots = realAll('contentRoots', options.contentRoots ?? {});
  const pages = PUBLIC || DEMO ? {} : realAll('htmlEntries', options.htmlEntries ?? {});
  const extraDirs = [...new Set([...(options.extraDirs ?? []).map((d) => real('extraDirs', d)), ...Object.values(packages), ...(register ? [dirname(register.full), dirname(register.core)] : [])])];
  const content = contentDirs(root, roots);
  const alias = workspaceAlias(packages);
  return {
    root: VIEWER,
    base: './',
    // The story-step probe of the automatic step test (src/app/step-probe.ts, scripts/check-povesti.mjs): only with
    // OD_STEP_STATE=1; false in every other build, which drops the probe as dead code (the public dist is unchanged).
    // __OWN_DEM__: the story scene's own relief archive (packages/story-scene/src/scene/dem.ts, the examples' file as is):
    // none in the app (an empty name turns it off), as the examples' scene build without TERRAIN_PMTILES.
    define: { __OD_STEP_STATE__: JSON.stringify(process.env.OD_STEP_STATE === '1'), __OWN_DEM__: JSON.stringify('') },
    // privateSlots: `virtual:od-private` is the added pieces' registration and `virtual:od-private-core` its part for
    // Core, or both an empty module (nothing registered, or VITE_PUBLIC=1, the build and the dev server alike).
    // customMedia: the stylesheets' breakpoint names (`@media (--md-down)`) written out from src/core/breakpoints.ts.
    // contentRootsPlugin after the public plugins: it follows the patterns they add to the content globs.
    plugins: [
      customMedia(), sceneContent(), storyPageFiles(content.places), react(), privateSlots(PUBLIC ? null : register), appPackages(extraDirs, alias),
      serveData(roots.data ?? at('../../data')), thirdPartyLicenses(), dayAddresses(content.stories, undefined, content.places), storyDecisionsPlugin(root, content),
      seoApp(content.stories, undefined, at('public'), options.catalog ? real('catalog', options.catalog) : at('../../docs/catalog.csv'), content.places), securityHeaders(), basemapMirrorRegistry(), buildStamp(), debugSink(at('debug')),
      ...(Object.keys(pages).length ? [htmlEntries(VIEWER, pages)] : []),
      ...(options.extraPlugins ?? []),
      ...(PUBLIC ? [publicAllow(root, content), publicCatalog(content.places, content.stories), publicContent(root, content), publicStoryCut(root, content, options.storyEdits ? real('storyEdits', options.storyEdits) : undefined), publicCssComments(), publicAssetsPrune()] : []),
      contentRootsPlugin(root, roots),
    ],
    // The question service (GraphQL) runs beside the app; the dev server passes /graphql on to it.
    server: { fs: { allow: [root, ...Object.values(roots), ...extraDirs, ...Object.values(pages).map((f) => dirname(f))] }, proxy: { '/graphql': 'http://127.0.0.1:8787' } },
    // MapLibre 6 loads its worker as a separate file next to the library; pre-bundling would lose it.
    // (two copies of React / three.js after a fresh cache once left the end card's globe never ready in the export): the
    // libraries the lazy parts load (the start globe's three.js, its effects and controls) are pre-bundled at start, not
    // found mid-run, and each resolved to one copy.
    optimizeDeps: { exclude: ['maplibre-gl'], include: ['react', 'react-dom', 'react-dom/client', 'three', 'postprocessing', 'three-stdlib'] },
    // The workspace packages (`@orizont3d/core/...`, `@orizont3d/data/...`) are read from their sources through an alias (scripts/workspace-alias.ts).
    resolve: { alias, dedupe: ['react', 'react-dom', 'three'] },
    // "How it is made" is a page of its own: its script is not in the app's entry. The demo build
    // leaves "How it is made" out (it names the product). The public build carries only the pages of
    // scripts/public-allow.json `htmlEntries`.
    build: { sourcemap: false, rollupOptions: { input: { index: 'index.html', ...(DEMO ? {} : { about: 'about.html' }), ...htmlInputs(VIEWER, pages) } } },
  };
}
