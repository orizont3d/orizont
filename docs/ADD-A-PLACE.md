# Add a place

A place is one folder with one file: `places/<id>/place.json`. The viewer finds every `places/*/place.json` when it
starts. You write no code and register nothing.

This guide builds a place in two steps. First a place with no data of its own, which works at once. Then a place with
one data layer.

The file is checked against `schemas/place.schema.json`. The test `apps/viewer/src/core/public-guides.test.ts` checks
the examples of this guide against that schema.

## 1. A place with no data of its own

This place shows Cluj-Napoca on the base map, with 3D terrain from an open source. It needs no download.

Save this as `places/cluj-napoca/place.json`:

```json
{
  "id": "cluj-napoca",
  "type": "oras",
  "name": { "en": "Cluj-Napoca", "ro": "Cluj-Napoca" },
  "country": "RO",
  "center": [23.5899, 46.7712],
  "bbox": [23.48, 46.72, 23.72, 46.81],
  "camera": { "zoom": 13, "pitch": 50, "bearing": 0 },
  "timezone": "Europe/Bucharest",
  "defaultTheme": "civic",
  "modules": ["relief"],
  "sources": {
    "terrain": {
      "kind": "raster-dem",
      "url": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
      "credit": "terrain"
    }
  },
  "credits": {
    "terrain": {
      "text": "Terrain Tiles (AWS Open Data). United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration",
      "license": "open data, attribution",
      "url": "https://registry.opendata.aws/terrain-tiles/",
      "tier": "A"
    }
  }
}
```

From `apps/viewer/`, run `npm run dev` and open http://localhost:5173/?place=cluj-napoca. The map opens on the place,
with the camera of the file. In 3D the map stands on the place's terrain at its true heights, with any layer or none;
the 2D map stays flat. The place offers one layer: the terrain (module `relief`), which adds the shaded relief and
lifts the heights 1.3 times. Add `&m=relief` to the address to open with it on.

### The fields

These fields are required:

| Field | What it is |
|---|---|
| `id` | lowercase letters, digits and hyphens; the same as the folder name and the `?place=` value |
| `type` | the kind of place: `oras` (city), `comuna` (commune), `zona` (area) or `tara` (country). A module says which kinds it works on (`appliesTo`) |
| `name` | the name in English (`en`) and Romanian (`ro`); the interface has both languages |
| `country` | the ISO 3166-1 code, two capital letters |
| `center` | `[longitude, latitude]` |
| `bbox` | `[west, south, east, north]`, in degrees |
| `camera` | the opening view: `zoom`, `pitch` (0 to 85) and `bearing` |
| `timezone` | an IANA time zone, for the light and the sun at a given hour |
| `defaultTheme` | the folder name of a theme in `themes/` |
| `modules` | the module ids to offer, in the order of the layer panel |
| `sources` | the data layers (next section) |
| `credits` | the credit of each source (next section) |

`places/cluj-napoca/place.json` is a full example with many optional fields. Each optional field has a description in
the schema. Two are useful early:

- `visible`: `false` keeps the place off the start globe and the place list. A link with `?place=<id>` still opens it.
- `osmBoundary`: the OpenStreetMap relation id of the outline, for your own records. The viewer does not download it.

## 2. Sources and credits

Each entry of `sources` is one layer. Its key is the source id that modules ask for in `requires`.

| Field | What it is |
|---|---|
| `kind` | how the file is read (list below) |
| `url` | a path under `data/` or a full address |
| `credit` | a key of `credits` |

The kinds the viewer draws: `pmtiles` (vector tiles in one file), `geojson`, `json` (a module's own format),
`raster-dem` (terrain tiles, Terrarium encoding), `pmtiles-raster`, `raster-clip` (an XYZ or WMS raster cut to its
coverage), `image` (one georeferenced picture) and `arcgis` (a public ArcGIS layer read live). The schema lists more
kinds that are reserved for tools outside the viewer.

Each entry of `credits` says where the data comes from:

| Field | What it is |
|---|---|
| `text` | the full credit, as the source asks for it |
| `license` | the license, an SPDX id when there is one (`ODbL-1.0`, `CC-BY-4.0`) |
| `url` | the license or the source page |
| `tier` | `A` open license, `B` non-commercial, `C` proprietary under its terms, `D` license not confirmed |

The credit of a layer is on screen for as long as the layer is: in its legend and in the map's attribution. A layer
with no credit has no known license. Do not publish it.

A build with `VITE_PROFILE=commercial` leaves out the modules whose credits do not allow commercial use: only tier A
and tier C sources stay.

## 3. A place with one data layer

Most layers are files you make yourself. This example adds the drinking water taps that OpenStreetMap volunteers
mapped in the city.

**Make the file.** Any tool that writes GeoJSON in WGS 84 works. For example, with `osmium` and an OpenStreetMap extract
of the region (from a mirror such as Geofabrik):

```bash
osmium extract --bbox 23.48,46.72,23.72,46.81 romania-latest.osm.pbf -o cluj.osm.pbf
osmium tags-filter cluj.osm.pbf n/amenity=drinking_water -o water.osm.pbf
osmium export water.osm.pbf -o drinking-water.geojson
```

Put the file in `data/cluj-napoca/drinking-water.geojson`. The folder `data/` sits at the root of the repository, next
to `apps/`. It is not in git (see `docs/DATA.md`). The dev server serves it at `/data/` with range requests.

**Add the source and its credit** to `places/cluj-napoca/place.json`:

```json
{
  "sources": {
    "drinking-water": { "kind": "geojson", "url": "data/cluj-napoca/drinking-water.geojson", "credit": "osm" }
  },
  "credits": {
    "osm": {
      "text": "(c) OpenStreetMap contributors",
      "license": "ODbL-1.0",
      "url": "https://www.openstreetmap.org/copyright",
      "tier": "A"
    }
  }
}
```

Merge these entries with the ones you have: keep `terrain` in both objects.

**Offer a module that reads it.** No module of this repository reads `drinking-water`. `docs/ADD-A-MODULE.md` writes
one, step by step. When it is there, add its id to `modules`. A module is offered only when the place has every source
in its `requires`.

### Larger layers: PMTiles

A GeoJSON file is read whole. For more than a few thousand features, use PMTiles: the browser then reads only the
tiles in view, with HTTP range requests. For example, with `tippecanoe`:

```bash
tippecanoe -o buildings.pmtiles -l buildings -zg --drop-densest-as-needed buildings.geojson
```

The source is then `{ "kind": "pmtiles", "url": "data/<id>/buildings.pmtiles", "credit": "..." }`, and the module's
layers name the tile layer with `source-layer`.

## 4. The manifest (optional)

`data/<id>/manifest.json` describes the data of a place: one entry per source id. The viewer reads from it the city-wide
totals, the date of the data and the numbers that stories write as `{drinking-water.count}`. Without a manifest the
place still works: those numbers read "-".

```json
{
  "drinking-water": {
    "source": "OpenStreetMap, amenity=drinking_water",
    "url": "https://www.openstreetmap.org",
    "license": "ODbL-1.0",
    "extracted": "2026-12-01T10:00:00Z",
    "count": 0,
    "stats": {},
    "files": { "drinking-water.geojson": "0123456789abcdef" }
  }
}
```

Write the real values. `count` is the number of features. Each value in `files` is the first 16 hex characters of the
file's SHA-256 (`sha256sum drinking-water.geojson | cut -c1-16`). The viewer compares the files with these digests only
when the link carries `f=verify-data`. The full format is `schemas/manifest.schema.json`.

Unknown values stay unknown. Write `null`, never a guess. The viewer shows a missing value as missing, never as zero.

## 5. Check and publish

- `npm test` (from `apps/viewer/`) runs the unit tests.
- Open `?place=<id>`, turn each layer on, and read its legend, its list view and its credit.
- Publishing is a static build plus the `data/` folder on a host that answers range requests. The steps are in the
  README, "Add your own city", step 6, and the hosting rules in `docs/DATA.md`.

## What you cannot do yet

- **No data tools.** The tools that build a place's layers from raw sources are not in this repository. You make the
  files with your own tools (GDAL, osmium, tippecanoe, QGIS, a script).
- **No place validator command.** The schema is the reference. The test of this guide shows how to check a file with
  `ajv`.
- **Neighborhoods** (`subunits`) need per-neighborhood files that the data tools write. A place without them works;
  the modules that rank neighborhoods show nothing.
