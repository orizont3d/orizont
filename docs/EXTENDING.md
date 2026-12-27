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
