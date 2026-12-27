// The workspace packages (tools/monorepo/packages.json: import name -> directory) as bundler aliases, for every
// bundle of the app's sources: the dev server and the build (vite.config.ts), the tests (vitest.config.ts, through it),
// the story page's map chunk (story-static/map-build.ts) and the bundles the tests make themselves. The packages are
// read from their sources: `@orizont3d/core/project/model` is packages/core/src/project/model.ts, `@orizont3d/data/manifest` is
// packages/data/src/manifest.ts. Nothing is linked or
// installed. The same table is in tsconfig.app.json (`paths`), for the type check.
import { resolve } from 'node:path';

export const WORKSPACE_ALIAS: Record<string, string> = {
  '@orizont3d/core': resolve(import.meta.dirname, '../../../packages/core/src'),
  '@orizont3d/data': resolve(import.meta.dirname, '../../../packages/data/src'),
  // What a map story draws besides the map's layers (the card's chart, the reading's clock), shared with the Map
  // Stories examples' scene engine (packages/story-scene/README.md)
  '@od/story-scene': resolve(import.meta.dirname, '../../../packages/story-scene/src'),
  // the story library as the Map Stories examples vendor it (its `index.js`, its `page.js`), the files the examples'
  // story page imports by this name (their import map); packages/story-scene/vendor/maplibre-story/VENDOR.md
  '@orizont3d/maplibre-story': resolve(import.meta.dirname, '../../../packages/story-scene/vendor/maplibre-story'),
  // Private code names OpenCity's own folders by these names (tools/monorepo/packages.json `aliases`); after the
  // split they point into the opencity dependency.
  '@opencity/viewer': resolve(import.meta.dirname, '../src'),
  '@opencity/modules': resolve(import.meta.dirname, '../../../modules'),
  '@opencity/themes': resolve(import.meta.dirname, '../../../themes'),
  '@opencity/schemas': resolve(import.meta.dirname, '../../../schemas'),
};

/** The table with the packages an app built on the viewer adds (`extraPackages` of scripts/viewer-config.ts: import name ->
 *  folder); a name of the table itself is never taken over. */
export function workspaceAlias(extra: Record<string, string> = {}): Record<string, string> {
  for (const name of Object.keys(extra)) if (name in WORKSPACE_ALIAS) throw new Error(`extraPackages: ${name} is already a workspace package`);
  return { ...WORKSPACE_ALIAS, ...extra };
}

/** The folders outside the app whose files import the app's npm packages (react, three, maplibre-gl) and have no
 *  node_modules of their own: a bare import from one of them is resolved as if the app's entry had written it. */
export const OUTSIDE_DIRS = ['packages/story-scene'].map((d) => resolve(import.meta.dirname, '../../..', d) + '/');

/** The plugin for it (the build, the dev server, the tests). `extraDirs`: more such folders (an npm package the app does not
 *  have is then looked up from the folder itself). Typed loosely: this file imports nothing of Vite. */
export function appPackages(extraDirs: string[] = [], alias: Record<string, string> = WORKSPACE_ALIAS): { name: string; enforce: 'pre'; resolveId(this: { resolve(source: string, importer?: string, options?: object): Promise<unknown> }, source: string, importer: string | undefined, options: object): Promise<unknown> | null } {
  const entry = resolve(import.meta.dirname, '../src/main.tsx');
  const dirs = [...OUTSIDE_DIRS, ...extraDirs.map((d) => resolve(d) + '/')];
  const workspace = (source: string) => Object.keys(alias).some((n) => source === n || source.startsWith(`${n}/`));
  return {
    name: 'od-app-packages',
    enforce: 'pre',
    resolveId(source, importer, options) {
      if (!importer || !/^[@a-z]/i.test(source) || workspace(source)) return null;
      if (!dirs.some((d) => importer.startsWith(d))) return null;
      return this.resolve(source, entry, { ...options, skipSelf: true });
    },
  };
}
