# Architecture

Orizont is a static web app over static data. There is no backend and no database. Everything the browser needs is a
file that any static host can serve.

```
 places/*/place.json   themes/*/theme.json   modules/*/index.ts   stories/*.json
        |                                  (read at build time, no registration)
        v
 apps/viewer  (React, MapLibre GL JS, Three.js)  <--  data/<place>/*.pmtiles, *.geojson, manifest.json
        |                                              (static files, HTTP range requests)
        v
 the URL holds the whole view: place, theme, layers, camera, story, step, language
```

## 1. Content is data

Four kinds of content live at the root of the repository. The viewer finds them with `import.meta.glob` when it is
built or started (`apps/viewer/src/core/content.ts`). A new place, theme, module or story needs no code change and no
registration.

| Content | File | Format | Guide |
|---|---|---|---|
| a place | `places/<id>/place.json` | `schemas/place.schema.json` | `docs/ADD-A-PLACE.md` |
| a layer | `modules/<id>/index.ts` | the `OdModule` type, `apps/viewer/src/core/module.ts` | `docs/ADD-A-MODULE.md` |
| a story | `stories/<id>.json` | `schemas/story.schema.json` | `docs/WRITING-A-STORY.md` |
| a look | `themes/<id>/theme.json` | the `Theme` type, `apps/viewer/src/core/types.ts` | none yet |

A theme may name another one in `extends`. The viewer merges them when it loads (`apps/viewer/src/core/config.ts`).

## 2. Data

The data of a place is not in the repository. It sits in `data/<place>/`, next to the app or on another host
(`VITE_DATA_BASE`). `docs/DATA.md` describes the files and the hosting rules.

- **Streamed, never downloaded whole.** A large layer is a PMTiles archive. The browser reads only the tiles in view,
  with HTTP range requests (the `pmtiles://` protocol in MapLibre). There is no tile server.
- **The manifest.** `data/<place>/manifest.json` gives each layer its source, license, date, count and file digests.
  The viewer shows the city-wide totals and dates from it, and fills the `{layer.key}` numbers of story texts. The code
  is `packages/data/src/manifest.ts`.
- **Missing stays missing.** A value the data does not have is shown as unknown, never as zero or a guess.
- **Credits follow the layers.** Each source names its credit in `place.json`. The credit is in the legend and the map's
  attribution for as long as the layer is on.

## 3. From a layer to a table

The core of the viewer is the same loop for every module:

1. The place offers a module when it lists it and has every source in its `requires`
   (`availableModules` in `apps/viewer/src/core/module.ts`).
2. The viewer adds the place's sources (`<place>/<source>`) and the module's layers (`od:<layer>`) to the map
   (`apps/viewer/src/map/style-layers.ts`).
3. When the map settles, it reads the features on screen (`queryRenderedFeatures`) and hands them to the module:
   `rows`, then `listView` (the table), `stats` (the numbers in view) and `story` (one sentence).
4. The table and the map always show the same objects. The table is the accessible alternative to the map.

## 4. One state, in the URL

Place, theme, layers, camera, story, step and language live in one state, mirrored into the address
(`apps/viewer/src/core/url-state.ts`). Any view can be shared and reproduced from its link. The main parameters:

| Parameter | What it sets |
|---|---|
| `place` | the place id |
| `story` | the story id |
| `s` | the step of the story, from 1 |
| `m` | the layers, as module ids separated by commas |
| `theme` | the theme id |
| `cam` | `lng,lat,zoom,bearing,pitch` |
| `l` | the language, `en` or `ro` |
| `embed=1` | the embedded view (see the README, "Put a map in your page") |

## 5. Stories

A story is a list of steps. A step sets the camera, the layers, the theme and the clock, and shows a text. Before it
plays, the viewer paces each step (at least as long as its text takes to read, camera moves within a speed limit) in
`apps/viewer/src/core/video-timeline.ts`. Camera moves are explicit requests, so a story moves the map without fighting
the reader. With `prefers-reduced-motion`, the camera does not fly.

## 6. The code

| Folder | What it holds |
|---|---|
| `apps/viewer/src/core/` | the model and the pure logic: types, the module contract, the URL state, stories, time, credits. Most tests live here |
| `apps/viewer/src/map/` | the MapLibre side: sources, layers, labels, terrain, light |
| `apps/viewer/src/three/` | the Three.js layers drawn inside the map (3D buildings, trees, sky, effects), WebGPU first with a WebGL 2 fallback |
| `apps/viewer/src/ui/` | the React components: panels, legends, tables, the story player |
| `apps/viewer/src/i18n/` | the interface texts in English and Romanian |
| `apps/viewer/scripts/` | the build plugins and the checks run by `npm` scripts |
| `packages/core/` | `@orizont3d/core`: the project model, the command bus, the layer model, the license gate |
| `packages/data/` | `@orizont3d/data`: the manifest, the data paths, the file digests |

**The direction of the dependencies is fixed.** `@orizont3d/core` imports nothing from the viewer or from
`@orizont3d/data`. `@orizont3d/data` imports `@orizont3d/core` and nothing from the viewer. The viewer and the modules
import both. A module imports only from `apps/viewer/src/core/` (types and small helpers), never the UI or the map code.

The packages are not installed from npm. The viewer reads their sources through an alias
(`apps/viewer/scripts/workspace-alias.ts`). Each package's README says more.

**The standalone tools** (`@orizont3d/astronomy`, `@orizont3d/relief` and the others in the README, "Tools")
are separate repositories under the MIT license. They never import Orizont.

## 7. What is not here

This repository is the open engine. These parts are not in it:

- the tools that build a place's layers from raw sources;
- the camera editor and the video export;
- the modules and stories whose data is not confirmed as open.

The viewer has a few optional slots for parts that are not in this repository (`apps/viewer/src/core/private-slots.ts`).
Here they stay empty and draw nothing. `docs/EXTENDING.md` shows how an app of your own fills them.

## 8. Checks

From `apps/viewer/`:

| Command | What it checks |
|---|---|
| `npm test` | the unit tests (vitest), the packages included |
| `npm run lint` | oxlint |
| `npm run licenses` | every dependency has an OSI-approved license |
| `npm run scan-keys` | no key or secret in the files git tracks |
| `npm run e2e` | a browser smoke test: the example story in headless Chromium, with an accessibility check on each step |
| `npm run build:public` then `npm run check:public` | the build of the live app and its checks: size limits, no code outside the public set, the published stories |

## 9. Accessibility

The target is WCAG 2.2 AA. Every layer has a table with the same numbers. The controls work from the keyboard with a
visible focus. Texts and legends keep AA contrast. `prefers-reduced-motion` stops camera flights and animated effects.
A page that fails with a screen reader, a keyboard or a zoom of 200% is a bug.
