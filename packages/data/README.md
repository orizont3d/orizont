# @orizont3d/data

The data of a place as the app reads it: the manifest, the data paths and the integrity check of the files. No logic
changed in the move.

## The rule

**Nothing in here imports the viewer.** A file of this package imports only other files of this package, `@orizont3d/core`,
npm packages and node built-ins. The direction between the two packages is fixed: `@orizont3d/data` may import `@orizont3d/core`,
`@orizont3d/core` never imports `@orizont3d/data`.

The rule is checked, not trusted:

- `npx tsc -p ../../packages/data/tsconfig.json --noEmit` (from `apps/viewer/`) type-checks the package by itself:
  only `src/` and the files of `@orizont3d/core` it imports are in the program, so a file that reaches into the viewer does
  not compile; `npx tsc -p ../../packages/core/tsconfig.json --noEmit` has no path to `@orizont3d/data`, so an import of it
  from the kernel does not compile either;

## What is in it

| File | What it holds |
|---|---|
| `src/manifest.ts` | the manifest of a place (`data/<place>/manifest.json`): its types (`Manifest`, `LayerManifest`, `Series`), the hook that loads it (`useManifest`), the number formats and the `{layer.key}` placeholders of the texts (`fillNumbers`, `fillMarked`, `statOf`), and the date a layer may show (`sourceDate`, `sourceDateText`, `dataDay`): `extracted` is the day the step ran, `osm_data_date` the day the OpenStreetMap data is from; an OSM layer reads "OpenStreetMap data of {day}" / "Date OpenStreetMap din {day}", or "processed {day}" / "procesat {day}" when only the run date is known, never "extracted" |
| `src/data.ts` | where the data files live: a relative path against `VITE_DATA_BASE` or the page itself (`dataUrl`), the registered paths of a place |
| `src/data-integrity.ts` | the digests of the manifest read in the viewer: which whole files are checked, and the layers whose bytes changed |
| `src/file-digest.ts` | the check itself: the first 16 hex characters of a file's SHA-256, the same as `pipeline/verify.py` |
| `src/load-retry.ts` | a dynamic import tried again a few times before the error reaches the boundary (`withRetry`, a `lazy` with retry) |
| `src/text-marks.ts` | the `[[word]]` marks of a text drawn on the frame: split, strip, the mark colors and their contrast |
| `src/flagged-modules.ts` | the modules a place offers only on a visit that asks for them with `?f=<flag>` |

A test is next to its subject when everything it imports is in the package (`data`, `data-integrity`, `file-digest`,
`load-retry`). `text-marks.test.ts` stays in the viewer (`apps/viewer/src/core/`): it draws the marks with the
viewer's `ui/` and reads the stories.

## How it is used

By name, without an extension: `import { fillNumbers, type Manifest } from '@orizont3d/data/manifest'`.

The package is not linked or installed. Its sources are read through an alias, the same way as `@orizont3d/core`:

- the type check: `paths` in `apps/viewer/tsconfig.app.json`.

`data.ts` and `data-integrity.ts` read `import.meta.env`, so the package is built by a bundler that defines it (Vite);
its `tsconfig.json` takes the type from `vite/client`. `manifest.ts` and `load-retry.ts` import `react`, a peer
dependency at the viewer's version.

The tests run in the viewer's suite (`apps/viewer/vitest.config.ts` includes `packages/*/src`), from `apps/viewer/`:
`npx vitest run packages/data`. The package has no `node_modules` of its own: `package.json` names what its files
import at the versions of `apps/viewer/package.json`, and they are resolved from the viewer.

## Adding a file

A new file that imports only the package and `@orizont3d/core` goes here.

## The npm package

The package is released with its sibling, in lockstep (`core` and `data` always carry the same version, 0.1.0 now),
under Apache-2.0. It depends on `@orizont3d/core` of the same version; `npm run build` builds core first when its `dist/` is missing. The app does not use the build: it reads `src/` through its aliases, as above.

- `npm run build` (in `packages/data/`, after `npm install` in `apps/viewer`, whose TypeScript it uses) writes `dist/`:
  the JavaScript and the `.d.ts` files of `src/` without the tests (`tsconfig.build.json`, by `../build-dist.mjs`).
  Relative imports are written in full in `dist/` (`./model.js`), so the files load in Node as well as in a bundler.
- `exports` lists the public subpaths one by one (`@orizont3d/data/<path>` is `dist/<path>.js` with its `.d.ts`); a file that
  is not listed is internal. `"sideEffects": false`: no file does anything when imported.
- `react` is a peer dependency (`manifest`'s hook, `load-retry`'s `lazy`); no peer dependency on `maplibre-gl` or `three`: no file of the package imports them. `data` and `data-integrity` read `import.meta.env`, so the package expects a bundler that defines it (Vite does).
- `npm pack --dry-run` builds first (`prepack`) and lists only `dist/`, `README.md`, `LICENSE`, `NOTICE` and
  `package.json`.
- `node --test packages/packages.test.mjs` (from the repository root) checks the boundary (no file of a package, tests
  included, imports the viewer or a private folder; `core` never imports `data`) and the manifests (one version,
  the license, the repository, every `exports` entry has its source, a peer dependency only for what is imported).
