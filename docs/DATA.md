# Data

Data is not in this repository. The viewer reads static files next to the app, in `data/<place-id>/`:

| File | What it is |
|---|---|
| `manifest.json` | one entry per layer: source, license, extraction date, count, bounding box, checksums of the files |
| `*.pmtiles` | vector tiles of a layer (buildings, trees, transit, ...), read with HTTP range requests |
| `*.geojson`, `*.json` | small layers and per-neighborhood numbers |

Any static host works if it answers range requests (`Accept-Ranges: bytes`) and, for another origin, sends CORS
headers that allow the `Range` header and expose `Content-Range`, `Content-Length`, `Accept-Ranges` and `ETag`.

## The example place: Cluj-Napoca

`places/cluj-napoca/place.json` lists the layers and credits of the example, and `stories/` has four stories on it.
`ATTRIBUTION.md` lists every source that is.

- **Archive**: about 224 MB, the layers of the four stories only. Download it from the release page with its
  `.sha256`, unpack it into `data/cluj-napoca/`, and run the app.
- **Buildings: Overture Maps (ODbL)**, with the same height rule as every place: a measured height first, else floors
  x 3.2 m, else the next source, else no height (drawn as unknown, never as a made-up number).
- **Outline: OpenStreetMap** (ODbL).

### Layers (generated from the manifest)

| Layer | Source | License | Size (MB) | Verdict | Why |
|---|---|---|---:|---|---|
| `s2` | Copernicus Sentinel-2 L2A true colour (TCI), via Earth Searc | Copernicus Sentinel data, free and open (attributi | 139.4 | ship |  |
| `ortho` | MApN, Agentia de Informatii Geospatiale a Apararii: Ortofoto | CC-BY-4.0 | 57.3 | ship |  |
| `buildings` | Overture Maps Foundation, buildings, release 2026-10-21.0 | ODbL-1.0 (footprints and tags from OpenStreetMap); | 15.7 | ship |  |
| `terrain` | Mapterhorn (Copernicus GLO-30 at this zoom: DLR e.V. 2010-20 | Copernicus full, free and open licence | 3.4 | ship |  |
| `flood-anar` | extents: ABA Somes-Tisa Open Data, "Hazard 10% / 1% / 0.1% - | extents and depth CC BY 4.0 (tier A); depth by the | 2.9 | ship |  |
| `missing-trees` | Missing trees (exploratory model) on OpenStreetMap streets a | ODbL-1.0, CC-BY-4.0 and CDLA-Permissive-2.0 (each  | 2.3 | ship |  |
| `noise` | OpenStreetMap roads, railways and runways; noise levels esti | ODbL-1.0 | 1.0 | ship |  |
| `trees` | OpenStreetMap (natural=tree) | ODbL-1.0 | 0.4 | ship |  |
| `transit` | OpenStreetMap (public transport routes) | ODbL-1.0 | 0.4 | ship |  |
| `flood` | Copernicus DEM GLO-30 (ESA) + OpenStreetMap rivers, coast an | Copernicus DEM licence + ODbL-1.0 | 0.3 | ship |  |
| `water` | OpenStreetMap (waterways, culverts, water bodies) | ODbL-1.0 | 0.2 | ship |  |
| `furniture` | OpenStreetMap, amenity=bench / waste_basket, highway=traffic | ODbL-1.0 | 0.2 | ship |  |
| `geology` | Harta geologica a Romaniei 1:1.000.000 (IGR, 1978; Sandulesc | CC BY 4.0 | 0.1 | ship |  |
| `paving` | OpenStreetMap paved areas (surface=sett / cobblestone / pavi | ODbL-1.0 | 0.1 | ship |  |
| `crossings` | OpenStreetMap, highway=crossing with markings | ODbL-1.0 | 0.1 | ship |  |
| `districts` | OpenStreetMap district polygons (place=suburb / quarter / ne | ODbL-1.0 | 0.0 | ship |  |
| `weather` | ANM Meteo Romania, Date deschise: daily climate stations 187 | CC BY 4.0 | 0.0 | ship |  |
| `landmarks` | OpenStreetMap, named landmarks | ODbL-1.0 | 0.0 | ship |  |
| `citywalls` | OpenStreetMap barrier=city_wall, historic=citywalls, histori | ODbL-1.0 | 0.0 | ship |  |

Shipped: 223.6 MB. Target: 35 MB.

Verdict `ship`: the layer is in the archive.

## Your own data

A layer is a source id in `place.json` and a file in `data/<place-id>/`. A source without a license is not accepted by
the manifest schema (`schemas/manifest.schema.json`): write the license down, or leave the layer out. Missing data is
shown as missing, never guessed.
