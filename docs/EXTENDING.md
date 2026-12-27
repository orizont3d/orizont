# Build your own app on the viewer

Your app stays in a repository of its own and uses a checkout of this one as its engine. Nothing here names your files:
your config calls the viewer's and says, by absolute path, what it adds. A path that does not exist stops the build.

## The build

```ts
// my-app/vite.config.ts
import { resolve } from 'node:path';
import { createViewerConfig } from '../orizont/apps/viewer/vite.config.ts';

const at = (p: string) => resolve(import.meta.dirname, p);
const viewer = createViewerConfig({
  privateRegister: { full: at('src/register.ts'), core: at('src/register-core.ts') },
  extraPackages: { '@my/tools': at('tools') },
  contentRoots: { stories: at('stories'), places: at('places'), data: at('data') },
  htmlEntries: { bench: at('bench.html') },
});
export default { ...viewer, build: { ...viewer.build, outDir: at('dist'), emptyOutDir: true } };
```

| Option | What it is |
|---|---|
| `privateRegister` | the files that register your pieces: `full` for the app, `core` for a page built on Core |
| `extraPlugins` | your Vite plugins, after the viewer's |
| `extraPackages` | import names of your folders |
| `extraDirs` | other folders whose files are part of the build; their npm imports are the viewer's copies |
| `contentRoots` | `stories`, `places`, `layouts`, `data`: each folder is read in place of this repository's |
| `storyEdits` | the edits the public form of your stories takes (JSON) |
| `catalog` | the layer catalog of the about page (CSV) |
| `htmlEntries` | more pages, name to file; `index` replaces the viewer's own |

With `VITE_PUBLIC=1` the registration and the pages are never read, and a file from outside this repository in a chunk stops
the build (npm packages and the content folders apart). Set `envDir` in your config to read your own `.env`.

Tests: `createVitestConfig` (`apps/viewer/vitest.config.ts`) takes the same options and `extraTests`, `skipTests` and
`ownTests: false` to run only yours. Type check: extend `apps/viewer/tsconfig.base.json`; a `paths` of your own replaces the
table there, so repeat it and add your names.

## Your pieces

The registration files run before the viewer's entry and only name loaders, so each piece stays a chunk of its own, fetched
on its first use. The slots and their types are in `apps/viewer/src/core/private-slot-types.ts`.

```ts
// my-app/src/register-core.ts
import { registerPrivate } from '@orizont3d/viewer/core/private-slots';
import { registerBaseTools } from '@orizont3d/viewer/adopt/registry';

registerPrivate({
  HostUi: () => import('./tools-host'),               // the host of the tools below
  sheet1918: () => import('./sheet'),                 // the sheet round a clip with `furniture: 'harta1918'`
  privateContent: () => import('./content'),          // more modules, themes and story templates
});
registerBaseTools([{ flag: 'measure', descriptor: () => import('./tools/measure') }]);
```

- `registerTools(added, aliases, order)` adds tools to the ones above; `registerPrivateRoute(name, page)`
  (`core/private-routes.ts`) adds a page of the app, opened by `?studio=<name>`.
- `hasPrivate(slot)` says whether a slot is filled; a button that opens an empty one is not shown.
- `withEngineFiles` and the second argument of `ownerOf` (`core/engine.ts`) add your folders to the engine registry.
- `requiredContent`, `publicInputs` and `fxPrivateNeeded` (`apps/viewer/scripts/public-allow.mjs`) take your content folders and
  the slots you fill, for a gate of your own.

## Your hosts

The build writes the Content-Security-Policy with the origins the public app reads from. Yours come from the environment of the
build, comma separated: `HEADERS_EXTRA_ORIGINS` (called and shown: a tile host, a data host) and `HEADERS_EXTRA_CONNECT` (only
called: a service of yours).

## Evidence of your own

`schemas/sources.json` says what each data source is. What was read to check a licence, and by whom, can stay in a file of
yours with the same ids; `readSourceRegistry({ evidence })` (`apps/viewer/src/core/licence/source-registry.ts`) lays it over the registry
for your checks. No build reads it.

```json
{ "sources": { "copernicus-dem": { "verifiedAt": "2026-01-02", "verifiedBy": "me", "evidence": [], "licenceNote": "" } }, "added": [] }
```

It fails on an id the registry does not have, on a field that belongs to the registry and on a file that is not there.
