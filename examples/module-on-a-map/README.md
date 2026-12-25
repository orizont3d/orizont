# Example: one module on a plain MapLibre map

This page draws one Orizont module on a plain MapLibre GL JS map. There is no viewer, no React and no data download.
It shows that a module is ordinary code that any map page can use.

It reads three files of this repository:

- the place: `places/cluj-napoca/place.json`
- the theme: `themes/civic/theme.json`
- the module: `modules/relief/index.ts` (3D terrain with a hillshade)

The terrain tiles come from their open source (Terrain Tiles on AWS Open Data). The base map is OpenFreeMap. Both need
a network connection.

## Run it

You need Node 22 or newer and npm.

```bash
cd examples/module-on-a-map
npm install
npm run dev
```

Open the address the server prints, normally http://localhost:5173/. You see Cluj-Napoca in 3D, with the hillshade of
the relief module under the labels. The panel on the left shows the module's question, its legend, its sentence, its
list view and the credit of its data.

`npm run build` writes a static page to `examples/module-on-a-map/dist`.

## How it works

`examples/module-on-a-map/module-on-map.ts` is the whole adapter. It takes a place, a module and a theme, and returns:

- the sources to add, named `<place>/<source>` as in the viewer;
- the module's layers, with the prefix `od:` on their ids, as in the viewer;
- the legend and the credits, in one language.

`examples/module-on-a-map/main.ts` adds them to the map and fills the panel.

## Limits

- The adapter handles two source kinds: `raster-dem` and `geojson`. The viewer handles more (PMTiles, rasters, live
  layers); its code for them is `apps/viewer/src/map/style-layers.ts`. A module on a PMTiles source needs the
  `pmtiles` protocol, which this example does not register.
- The theme is read as a file. `civic` extends no other theme, so the file is the whole theme. A theme with `extends`
  needs the viewer's theme loader.
- The list view has no rows here: the relief module draws no countable objects. A module on vector data fills its rows
  from `map.queryRenderedFeatures`, then calls `rows`, `listView`, `stats` and `story`. The contract is in
  `docs/ADD-A-MODULE.md`.
- The example is not part of the viewer's build or its tests. The test
  `apps/viewer/src/core/public-guides.test.ts` checks that the adapter gives valid sources and layers for this place and
  module.
