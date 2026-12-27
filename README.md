# Orizont

Orizont, the open engine behind MapTheClouds Map Stories, by MapTheClouds (maptheclouds.com): a map viewer for cities, built on open data with
MapLibre GL JS and Three.js. Layers are modules that answer one question about a place, each with a legend, its sources
and a list view of the same numbers. Stories are JSON files: chapters, texts in English and Romanian, and camera moves
over the same map. The packages are `@orizont3d/core` and `@orizont3d/data`.

**Status: version 0.1.0, released 2026-12-25. The interfaces between modules, themes and stories follow Semantic Versioning from this release on.**

One maintainer (MapTheClouds). Issues are welcome; code contributions come later (see `CONTRIBUTING.md`).

- Live app: https://stories.maptheclouds.com (the stories of Cluj-Napoca)
- Short clips of the stories and the other work: https://maptheclouds.com/work

3658 files (2341 source files with their tests).

## Quick start

You need Node 22 or newer, npm, and a network connection (for `npm ci` and the base map).

```bash
git clone https://github.com/orizont3d/orizont.git orizont
cd orizont/apps/viewer
npm ci
npm run dev
```

Open the address the server prints, normally http://localhost:5173/?place=cluj-napoca. The map shows Cluj-Napoca on the
OpenFreeMap base map (OpenStreetMap data). The data layers need the example data, which is a separate download; see
[What is not included](#what-is-not-included) and `docs/DATA.md`.

### Play a story

A story is one JSON file in `stories/`. Save this as `stories/lab-hello-cluj.json`:

```json
{
  "id": "lab-hello-cluj", "day": 0, "place": "cluj-napoca", "theme": "civic", "modules": [],
  "title": { "ro": "Salut, Cluj", "en": "Hello, Cluj" },
  "objective": { "ro": "Două priveliști ale orașului.", "en": "Two views of the city." },
  "steps": [
    { "cam": [23.59, 46.77, 15.2, -20, 60], "duration": 6,
      "text": { "ro": "Centrul, în jurul bisericii Sf. Mihail.", "en": "The center, around St Michael's church." } },
    { "cam": [23.5806, 46.7762, 14, 165, 45], "duration": 6,
      "text": { "ro": "De pe Cetățuie, spre dealuri.", "en": "From Cetățuia, toward the hills." } }
  ]
}
```

Restart `npm run dev` and open http://localhost:5173/?place=cluj-napoca&story=lab-hello-cluj. A step's `cam` is
`[longitude, latitude, zoom, bearing, pitch]` and `duration` is in seconds. `modules` lists the layers the story shows;
it is empty here, so the example needs no data. The file is checked against `schemas/story.schema.json`, and the
test `apps/viewer/src/core/readme-example.test.ts` reads this very block and checks it, so the README cannot drift from
the schema.

## Browsers

- **Needed**: WebGL 2 (MapLibre GL JS 6 draws only with it).
- **Optional**: WebGPU. The 3D overlays use it when the browser offers it and fall back to WebGL 2 otherwise.
- **Tested**: Chrome on desktop Linux, and headless Chromium in the browser smoke test (`npm run e2e`).
- **Not tested yet**: Firefox, Safari on macOS and iOS, and phones in general. They are expected to work where WebGL 2
  does, but nobody has gone through the stories on them. A report from one of them is very welcome.
- On a weak device the app picks a lighter mode (fewer effects); `?mode=2d` asks for the flat map.

## What is in the repository

| Folder | What it holds |
|---|---|
| `apps/viewer/` | the viewer: the app, its tests and its scripts (`npm` runs from here) |
| `packages/core/` | `@orizont3d/core`: the project model and its validation, storage, the command bus, the layer model |
| `packages/data/` | `@orizont3d/data`: the data of a place as the app reads it: the manifest, the data paths and the integrity check of the files |
| `modules/` | one folder per layer, each exporting an `OdModule` |
| `themes/` | the map themes |
| `places/` | one `place.json` per place (the example is `places/cluj-napoca/`) |
| `stories/` | stories as JSON, checked against `schemas/story.schema.json` |
| `schemas/` | the JSON Schemas of places, stories, manifests and the source registry |
| `docs/` | the data format (`DATA.md`) and one row per data source (`DATA-SOURCES.md`), and the guides below |
| `examples/` | small pages that use the engine outside the viewer |

## Guides

- [How it is built](ARCHITECTURE.md): content as data, the data, the module loop, the URL state, the folders.
- [Add a place](docs/ADD-A-PLACE.md): a `place.json`, its sources and credits, a data layer, the manifest.
- [Add a module](docs/ADD-A-MODULE.md): a new layer, its list view and its contract, step by step.
- [Write a story](docs/WRITING-A-STORY.md): steps, cameras, layers per step, numbers from the data.
- [Build your own app on the viewer](docs/EXTENDING.md): your plugins, content and pages, in a repository of your own.
- [One module on a plain MapLibre map](examples/module-on-a-map/README.md): the engine outside the viewer.

## The module contract

A module is a folder `modules/<id>/index.ts` whose default export is an `OdModule`, defined in
`apps/viewer/src/core/module.ts`. A module names the data it needs and is offered on a place only if the place has it.

- `id`, `engine`, `title`, `question`, `appliesTo`: who it is, and the question a resident would ask.
- `requires`: source ids from `place.json`; without them the module is not offered. `optional` ones are used when present.
- `credits(place)`: the keys of `place.credits` shown with the layer.
- `layers(theme, variant)`: the MapLibre layers; their ids get the prefix `od:` on the map.
- `legend(theme, variant)`: the swatches that say what the colors mean.
- `rows(features)`: one row per object on screen, and `listView(rows, lang)`: the same information as a table.
- `stats(rows)` and `story(stats, place, lang)`: the numbers in view, and a sentence made from them.
- Optional fields (`limits`, `notice`, `epochs`, `variants`, `terrain` and more) are described in `modules/README.md`.

A complete small example is [`modules/relief/index.ts`](modules/relief/index.ts); a place turns a module on by listing its
id in `place.json` under `modules`.

## Build, test, lint

From `apps/viewer/`:

```bash
npm run build      # type check (tsc -b) and production build into apps/viewer/dist
npm test           # unit tests (vitest)
npm run lint       # oxlint
npm run licenses   # fails on any dependency without an OSI-approved license
```

The browser smoke test (`npm run e2e`) opens the example story in headless Chromium, steps through it and runs an
accessibility check on each step, with no data and no network. Playwright is a development dependency only for this
test; nothing in the app uses it. Install the browser once with `npx playwright install chromium`.

## Add your own city

1. **The place.** Copy `places/cluj-napoca/place.json` to `places/<your-id>/place.json`. Change `id`, `name` (English
   and Romanian), `center`, `bbox`, `camera` and `timezone`. The file is checked against `schemas/place.schema.json`.
2. **The sources.** In `sources`, list each layer: its kind (`pmtiles`, `geojson`, ...), its file
   (`data/<your-id>/<layer>.pmtiles`) and the key of its credit. In `credits`, write each source's text, license, link
   and tier (A for an open license). A layer without a credit has no known license and should not be published.
3. **The modules.** In `modules`, list the modules to offer. A module is offered only when every layer in its
   `requires` is among your sources.
4. **Your data.** Put the files in `data/<your-id>/` with a `manifest.json` (one entry per layer: source, license,
   date, count, file names; see `schemas/manifest.schema.json`). Small layers can be GeoJSON; larger ones are best as
   PMTiles, made for example with `tippecanoe` from GeoJSON. Missing values stay missing: the viewer shows them as
   unknown, never as zero.
5. **A story.** Start from the short story in [Play a story](#play-a-story), saved as
   `stories/<number>-<slug>-<your-id>.json`, and change its `id`, `place`, `title`, `objective`, `theme`, `modules` and
   `steps`; every field is described in `schemas/story.schema.json` (each step: a camera
   `[lng, lat, zoom, bearing, pitch]`, a duration in seconds and a text in both languages). The place and the story are
   found by the app without any code change: restart `npm run dev` and open `?place=<your-id>`.
6. **Publish.** `npm run build` writes a static site to `apps/viewer/dist`. Serve it, with your `data/` folder next to it, from
   any static host that answers range requests (`Accept-Ranges: bytes`). For data on another origin, allow the `Range`
   header and expose `Content-Range`, `Content-Length`, `Accept-Ranges` and `ETag` in its CORS rules. See
   `docs/DATA.md`.

### Your own tiles in production

The layers are PMTiles files read with HTTP range requests, so there is no tile server to run: any object storage or
static host that answers `Range` works (for example Cloudflare R2, or nginx). The app reads them from `data/` next
to the build by default; to read them from another address, build with `VITE_DATA_BASE=https://your.host/path/`
(the files then sit under `<base>/<place>/`; the CORS rules are in `docs/DATA.md`). Check one file with `curl -sI -r 0-127 <url>`: the answer must be `206 Partial Content`.

### Live layers (optional proxy)

On the start globe, "Live layers" reads earthquakes, daily imagery, night lights, wind and relief straight from their
open sources. Satellites, aircraft, fires, air quality and ships go through a small caching proxy you run yourself
(not part of this repository): it holds any source keys as its own secrets, answers only your site's origin and only
GET on its known routes, and caches each answer. Build with `VITE_LIVE_PROXY_URL=https://your.proxy.host` to use it.
Without it, the build works and those five layers say "Live data needs a proxy"; no key ever goes into the app.

## Put a map in your page

The viewer is an app, not a library: there is no package to import yet. To show a place or a story inside another
page, use an iframe with `embed=1` in the address. The full-app controls are hidden; the data credits stay.

```html
<iframe src="https://stories.maptheclouds.com/?place=cluj-napoca&embed=1" title="Cluj-Napoca, MapTheClouds Map Stories"
        width="800" height="600" loading="lazy" style="border:0"></iframe>
```

The Share panel of the app writes this snippet for the view on screen, title included (an iframe needs one for screen
readers).

## What is not included

- **The example data** is not in the repository: it is a release archive (`cluj-napoca-example.tar.gz` and its `.sha256`
  on the Releases page). Unpack it so that `data/cluj-napoca/` sits next to `apps/`, and the data layers of the example
  stories appear. Only open sources are in it; `docs/DATA.md` lists every layer.
- **Data processing**: the tools that build a place's layers from raw sources are not part of this repository; the
  archive carries the layers already built.
- Modules whose sources are not yet confirmed as open are left out until they are.

## Report a problem

Open an issue on this repository: what you did, what you expected, what happened, your browser and your system. A
layer that shows something its data does not support, a legend that is unclear, or a page that fails with a screen
reader or a keyboard are bugs too. If you could not add your own city by following this README, that is a bug in the
README: please say where you got stuck.

For a security problem, do not open a public issue: see `SECURITY.md`.

## Accessibility

The target is WCAG 2.2 AA. The viewer is built so that every layer and chart has a list or table view with the same
numbers, the controls work from the keyboard with a visible focus, texts and legends keep AA contrast, and
`prefers-reduced-motion` stops camera flights and animated effects. The public screens are checked with axe in a
browser.
A page that fails with a screen reader, a keyboard or a zoom of 200% is a bug: please report it.

## Engine packages

`packages/core` (`@orizont3d/core`) and `packages/data` (`@orizont3d/data`) are also built as npm packages, released
together under one version (0.1.0) and the Apache-2.0 license. The app does not use the build: it reads their sources.

```bash
cd apps/viewer && npm install && cd ../..
cd packages/core && npm run build && npm pack --dry-run   # dist/ with the .d.ts files; the tarball holds dist/, README, LICENSE, NOTICE
cd ../data && npm run build && npm pack --dry-run
cd ../.. && node --test packages/packages.test.mjs        # the boundary (no package imports the app) and the manifests
```

Each package lists its public subpaths in `exports` (`@orizont3d/core/project/model`, `@orizont3d/data/manifest` and so
on); a file not listed there is internal. Neither package imports `maplibre-gl` or `three`; `@orizont3d/data` has
`react` as a peer dependency and expects a bundler that defines `import.meta.env` (Vite does).

## Tools

The engine has a family of standalone tools, each in its own repository under https://github.com/orizont3d and on npm,
under the MIT license. They work in any map project. The tools never import Orizont: the dependency goes only one way,
from Orizont to a tool, never back.

| Package | What it does | Demo |
| --- | --- | --- |
| [@orizont3d/astronomy](https://www.npmjs.com/package/@orizont3d/astronomy) | the Sun, the day, twilight, local time, seasons, the Moon, eclipses and planets for a place and a time | |
| [@orizont3d/relief](https://www.npmjs.com/package/@orizont3d/relief) | terrain analysis on an elevation grid: slope, aspect, roughness, curvature, sky view factor, landforms | |
| [@orizont3d/choropleth](https://www.npmjs.com/package/@orizont3d/choropleth) | choropleth classes and color ramps checked for contrast and color blindness, with an accessible legend | |
| [@orizont3d/ingest](https://www.npmjs.com/package/@orizont3d/ingest) | a user's file to clean WGS 84 GeoJSON features, in the browser or Node, with no network | |
| [@orizont3d/maplibre-three-models](https://www.npmjs.com/package/@orizont3d/maplibre-three-models) | glTF / GLB models and Three.js objects at true meter scale on a MapLibre map | [demo](https://orizont3d.github.io/maplibre-three-models/) |
| [@orizont3d/maplibre-paths](https://www.npmjs.com/package/@orizont3d/maplibre-paths) | trails that draw themselves, great-circle arcs and objects moving along a route | [demo](https://orizont3d.github.io/maplibre-paths/) |
| [@orizont3d/maplibre-trees](https://www.npmjs.com/package/@orizont3d/maplibre-trees) | procedural 3D trees from GeoJSON points, instanced with level of detail | [demo](https://orizont3d.github.io/maplibre-trees/) |
| [@orizont3d/maplibre-sun-shadows](https://www.npmjs.com/package/@orizont3d/maplibre-sun-shadows) | the shadows of buildings and trees for a date and time, as GeoJSON polygons | [demo](https://orizont3d.github.io/maplibre-sun-shadows/) |
| [@orizont3d/maplibre-sky](https://www.npmjs.com/package/@orizont3d/maplibre-sky) | sky and fog colors from the real Sun, by the hour and the place | [demo](https://orizont3d.github.io/maplibre-sky/) |
| [@orizont3d/maplibre-terrain-look](https://www.npmjs.com/package/@orizont3d/maplibre-terrain-look) | the cartographic look of terrain: hypsometric tints, bathymetry, hillshade, contours | [demo](https://orizont3d.github.io/maplibre-terrain-look/) |

The `maplibre-*` packages take a plain MapLibre GL JS map; `maplibre-gl` and `three` are peer dependencies.

## License

The whole statement, with what is not licensed (the names and the logo), is in `LICENSING.md`.

- **Code**: Apache-2.0 (see `LICENSE`). Use it, change it and ship it, also in closed or commercial work; keep the
  `NOTICE` file and say where the code comes from.
- **Own content** (the example stories, texts, numbers and derived layers made by this project, and the documentation):
  CC BY 4.0 (see `LICENSE-DATA`), credit "MapTheClouds, Orizont".
- **Third-party data, fonts and images** keep their own licenses, listed in `NOTICE`, `ATTRIBUTION.md`,
  `THIRD_PARTY.md` and `docs/DATA-SOURCES.md`. Data derived from OpenStreetMap stays under the ODbL.

## Data credits

The rule the app follows: **a layer's credit is on screen for as long as the layer is.** It sits in the layer's legend
and in the map's attribution, embed mode included, and goes away with the layer. If you make your own app or video from
these layers, keep the same rule.

Every data source is listed with its license, its tier and the credit to show in `ATTRIBUTION.md` and
`docs/DATA-SOURCES.md`; the notices of third-party code are in `THIRD_PARTY.md` and `NOTICE`.

## Contact

Questions and licensing: alexa@maptheclouds.com. Bugs and requests: open an issue (see `CONTRIBUTING.md`).

## Versions

Releases follow [Semantic Versioning](https://semver.org/) with tags `vX.Y.Z`; every change is listed in
`CHANGELOG.md`.

### Security checks and the SBOM

CodeQL scans the JavaScript and TypeScript code on every change to `main`, on every pull request and once a week;
OpenSSF Scorecard checks the repository's supply chain every week, and both report under the Security tab. Every
release has `sbom.cdx.json` attached: a CycloneDX list of the dependencies the build ships. The workflows start with
read-only permissions and every action is pinned to a commit.

## Cite

To cite the software, use `CITATION.cff` (GitHub shows it as "Cite this repository"). The data and the methods keep
their own citations, listed in `ATTRIBUTION.md` and in the legend of each layer.
