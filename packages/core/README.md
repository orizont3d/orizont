# @orizont3d/core

No logic changed in the move.

## The rule

**Nothing in here imports the viewer.** A file of this package imports only other files of this package, npm
packages and node built-ins.

The rule is checked, not trusted:

- `npx tsc -p ../../packages/core/tsconfig.json --noEmit` (from `apps/viewer/`) type-checks the package by itself:
  only `src/` is in the program, so a file that reaches into the viewer does not compile.

## What is in it

| Folder or file | What it holds |
|---|---|
| `src/project/` | the project model (`.od.json`): `model`, `validate` (the schema's checks in code), `io` (read and write the text), `store` (the edits as commands), `sections`, `widgets`, `raster-data` |
| `src/project-storage/` | where a project is kept: IndexedDB (`idb`), a file (`file`), a server (`server`), the autosave, the migrations between versions, the registry of local keys (`keys`), and an in-memory IndexedDB for tests |
| `src/commands/` | the command bus (undo and redo), the catalog of command ids and labels, and the page's shared bus and project |
| `src/layers/` | the layer model: the record of a layer (`types`), a property value fixed or by zoom or by data (`property`), the drawing order (`order`), the layer store |
| `src/analysis/` | the types of an analysis run and of the toolbox, the reader of the analysis parts of a project file, the provenance of a result |
| `src/annotations/` | the annotation model and its GeoJSON form |
| `src/licence/output-gate.ts` | the one license gate for what leaves the app |
| `src/attribute-filter.ts`, `src/feature-flags.ts`, `src/geo-metres.ts`, `src/lang.ts` | the leaves the files above reach: the attribute filter, the feature flags, degrees to metres, the `Lang` type |
| `src/projection-morph.ts`, `src/schematic-morph.ts` | drawing math with no dependency on a renderer |

A test is next to its subject when everything it imports is in the package. The tests that read the sources of the
whole app (the command catalog against every command id in use, the registry of local keys against every storage
call) stay in the viewer and read this package's sources too.

## How it is used

By name, without an extension: `import { emptyProject } from '@orizont3d/core/project/model'`. A folder with an index is
named in full: `@orizont3d/core/project-storage/index`.

The package is not linked or installed. Its sources are read through an alias:

- the type check: `paths` in `apps/viewer/tsconfig.app.json`.

The tests run in the viewer's suite (`apps/viewer/vitest.config.ts` includes `packages/*/src`), from `apps/viewer/`:
`npx vitest run packages/core`. The package has no `node_modules` of its own: `package.json` names what its files
import (`@types/geojson` for the sources; `vitest`, `ajv` and `ajv-formats` for the tests) at the versions of
`apps/viewer/package.json`, and they are resolved from the viewer.

## Adding a file

A new file that imports only the package goes here.

## The npm package

The package is released with its sibling, in lockstep (`core` and `data` always carry the same version, 0.1.0 now),
under Apache-2.0. The app does not use the build: it reads `src/` through its aliases, as above.

- `npm run build` (in `packages/core/`, after `npm install` in `apps/viewer`, whose TypeScript it uses) writes `dist/`:
  the JavaScript and the `.d.ts` files of `src/` without the tests (`tsconfig.build.json`, by `../build-dist.mjs`).
  Relative imports are written in full in `dist/` (`./model.js`), so the files load in Node as well as in a bundler.
- `exports` lists the public subpaths one by one (`@orizont3d/core/<path>` is `dist/<path>.js` with its `.d.ts`); a file that
  is not listed is internal. `"sideEffects": false`: no file does anything when imported.
- No peer dependency on `maplibre-gl` or `three`: no file of the package imports them. `@types/geojson` is an optional peer, for the GeoJSON types of the `.d.ts` files.
- `npm pack --dry-run` builds first (`prepack`) and lists only `dist/`, `README.md`, `LICENSE`, `NOTICE` and
  `package.json`.
- `node --test packages/packages.test.mjs` (from the repository root) checks the boundary (no file of a package, tests
  included, imports the viewer or a private folder; `core` never imports `data`) and the manifests (one version,
  the license, the repository, every `exports` entry has its source, a peer dependency only for what is imported).
