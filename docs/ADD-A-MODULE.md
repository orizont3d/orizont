# Add a module

A module is one map layer that answers one question a resident would ask. It draws the answer, and it always gives the
same information as a table. A module is one folder: `modules/<id>/index.ts`, whose default export is an `OdModule`.
The viewer finds every `modules/*/index.ts` when it starts. You register nothing.

The contract is the `OdModule` type in `apps/viewer/src/core/module.ts`. The field reference, with the optional fields,
is `modules/README.md`.

This guide writes a module for the drinking water layer of `docs/ADD-A-PLACE.md`, section 3.

## 1. Before the code: the question and the data

Write down three things first:

- **The question**, in the words of a resident: "Where can I fill a water bottle?"
- **The source** it needs: here the source id `drinking-water`, a GeoJSON of points.
- **What the data cannot say**: here, only the taps that someone mapped. A missing tap may still be there.

A module that cannot name its source and its limits is not ready.

## 2. The module

Save this as `modules/drinking-water/index.ts`:

```ts
import type { OdModule, Row } from '../../apps/viewer/src/core/module.ts';

const drinkingWater: OdModule = {
  id: 'drinking-water',
  engine: 'g5-people',
  title: { en: 'Drinking water', ro: 'Apă de băut' },
  question: { en: 'Where can I fill a water bottle?', ro: 'Unde îmi pot umple sticla cu apă?' },
  appliesTo: ['oras'],
  requires: ['drinking-water'],
  credits: (place) => [place.sources['drinking-water']?.credit ?? 'osm'],
  limits: {
    en: 'Only the taps someone mapped in OpenStreetMap. A tap that is missing from the map may still be there.',
    ro: 'Doar cișmelele cartate în OpenStreetMap. O cișmea care lipsește de pe hartă poate exista.',
  },
  layers: (t) => [{
    id: 'drinking-water', type: 'circle', source: 'drinking-water',
    paint: { 'circle-radius': 5, 'circle-color': t.palette.accent, 'circle-stroke-width': 1.5, 'circle-stroke-color': t.palette.bg },
  }],
  legend: (t) => [{ label: { en: 'drinking water tap', ro: 'cișmea' }, color: t.palette.accent, kind: 'point' }],
  rows: (features) => {
    const rows = new Map<string, Row>();
    for (const f of features) {
      // the same tap can come from two tiles: one row per position
      if (f.layer.id !== 'od:drinking-water' || f.geometry.type !== 'Point') continue;
      const [lng, lat] = f.geometry.coordinates;
      const id = `${lng.toFixed(6)},${lat.toFixed(6)}`;
      if (!rows.has(id)) rows.set(id, { id, name: typeof f.properties.name === 'string' ? f.properties.name : null });
    }
    return [...rows.values()];
  },
  listView: (rows) => ({
    caption: { en: 'Drinking water taps in view', ro: 'Cișmelele din zona vizibilă' },
    columns: [{ key: 'name', label: { en: 'Name', ro: 'Nume' } }],
    rows,
  }),
  stats: (rows) => [{ label: { en: 'Taps in view', ro: 'Cișmele în zona vizibilă' }, value: rows.length }],
  story: (stats, place, lang) => (lang === 'ro'
    ? `${place.name.ro}: ${stats[0].value} cișmele cartate în zona vizibilă.`
    : `${place.name.en}: ${stats[0].value} mapped drinking water taps in view.`),
};

export default drinkingWater;
```

The fields, in the order above:

| Field | What it does |
|---|---|
| `id` | the folder name; also the `?m=` value of a link |
| `engine` | the family the module belongs to, one of the ids of `EngineId` in `apps/viewer/src/core/engine.ts` (`g5-people` is "People, services, movement") |
| `title`, `question` | in English and Romanian; the question is shown first in the inspector |
| `appliesTo` | the kinds of place it works on (`oras`, `comuna`, `zona`, `tara`) |
| `requires` | source ids of `place.json`; a place without all of them does not offer the module |
| `credits(place)` | keys of `place.credits`, shown with the layer for as long as it is on |
| `limits` | what the layer cannot tell, in a sentence or two, shown with its provenance |
| `layers(theme, variant)` | MapLibre layer specifications. `source` is a source id of the place. The viewer adds the source as `<place>/<source>` and prefixes the layer id with `od:` |
| `legend(theme)` | the swatches that say what the colors mean |
| `rows(features)` | one row per object on screen. The features come from the map's `queryRenderedFeatures`, so the same object can come twice from two tiles: keep one row per object |
| `listView(rows, lang)` | the same information as a table: the accessible alternative to the map. Required |
| `stats(rows)` | the numbers in view |
| `story(stats, place, lang)` | one sentence made from the numbers, for the inspector and for screen readers |

Take the colors from the theme (`t.palette`, `t.mode`), so the module works on light and dark themes. A point or a line
must keep a contrast of 3:1 against the base map around it. Colors that carry meaning need a text in the legend, never
color alone.

## 3. The contract: checks.ts

Every module of this repository has a `checks.ts` next to `index.ts`. It says what the module reads and what it draws.
Save this as `modules/drinking-water/checks.ts`:

```ts
import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: 'drinking-water',
  level: 'complete',
  inputs: {
    sources: [{ id: 'drinking-water', required: true, fields: ['name'] }],
    manifest: ['drinking-water'],
  },
  outputs: { layers: ['drinking-water'], legend: 1 },
});
```

- `inputs.sources` repeats `requires` (`required: true`) and `optional` (`required: false`), with the feature
  properties the layers read (`fields`).
- `inputs.manifest` names the manifest entries the module reads.
- `outputs.layers` are the ids `layers(theme)` returns, without the `od:` prefix; `outputs.legend` is the least number
  of legend swatches.

The check itself is `checkModule` in `apps/viewer/src/core/module-checks.ts`, a pure function. In this release the
viewer reads the contracts as data; the notice that shows a failed check over the map is not part of this repository.
Call `checkModule` from your own test to use it.

## 4. Turn it on

1. Add `"drinking-water"` to `modules` in `places/cluj-napoca/place.json`.
2. From `apps/viewer/`, run `npm run dev`.
3. Open http://localhost:5173/?place=cluj-napoca&m=drinking-water.

Check four things on screen: the points, the legend, the list view (the same taps as the map) and the credit
"(c) OpenStreetMap contributors" in the attribution.

## 5. Test it

`npm test` (from `apps/viewer/`) runs the unit tests. A test of a module can call its functions directly, with no map.
The test `apps/viewer/src/core/public-guides.test.ts` does it for the code of this guide: it loads the module above,
draws its layers with a theme, and feeds `rows` the same tap twice.

`npm run lint` runs oxlint on the code.

## Examples in this repository

- `modules/relief/index.ts`: a raster module with a legend that changes with the theme, and no rows.
- `modules/step-free-stations/index.ts`: points from GeoJSON, classes with colors safe for color blindness, a list
  view, stats and a story with numbers.
- `examples/module-on-a-map/`: a module drawn on a plain MapLibre map, outside the viewer.

## What you cannot do yet

- **No generator for checks.ts.** You write the contract by hand.
- **No data tools.** A module reads files that already exist. The tools that build layers from raw sources are not in
  this repository.
- **The live app's set.** `npm run build:public` builds the set of the live app: the modules its published stories
  need. A new module is not in that set. Use `npm run dev` for your own modules.
- **Effects in 3D** (Three.js layers, the `effect` field) are drawn by viewer code, not by the module alone. Adding a
  new kind of effect means changing the viewer.
