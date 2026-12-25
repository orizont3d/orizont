# Data sources

Generated from `places/cluj-napoca/place.json` and the data manifest of the example (`data/cluj-napoca/manifest.json`). Tiers: A = open license (ODbL, CC BY, CC0, public domain), free use with attribution. Only tier A ships. A source, license or tier that is not written in the manifests is not shipped.

## Sources of the example place

| Source | License | Tier | Attribution to show | Layers |
|---|---|---|---|---|
| [Source: National Administration "Romanian Waters", datasets «Hazard 10% - ciclul II», «Hazard 1% - ciclul II», «Hazard 0.1% - ciclul II», licensed under CC BY 4.0.](https://harticiclul2.inundatii.ro/) | CC BY 4.0 | A | National Administration "Romanian Waters", «Hazard 10% / 1% / 0.1% - ciclul II», CC BY 4.0 | `flood-anar` |
| [Weather and climate: ANM, Meteo Romania, Date deschise (opendata.geo.meteoromania.ro)](https://opendata.geo.meteoromania.ro/) | CC BY 4.0 | A | Weather and climate: ANM, Meteo Romania, Date deschise (opendata.geo.meteoromania.ro) | `weather` |
| [Meta and World Resources Institute (WRI) - 2024. High Resolution Canopy Height Maps (CHM). Source imagery for CHM © 2016 Maxar. | CC BY 4.0 | A | Canopy: Meta & WRI, CC BY 4.0 | the base map and the credits line |
| [Copernicus DEM GLO-30 (c) DLR / Airbus, provided under COPERNICUS by the EU and ESA](https://registry.opendata.aws/copernicus-dem/) | free use with attribution | A | Copernicus DEM GLO-30 (c) DLR / Airbus, provided under COPERNICUS by the EU and ESA | `flood` |
| [Contains modified Copernicus Sentinel data 2025 (Sentinel-2 L2A true colour, June-August 2025), via Earth Search (Element84, AWS open data)](https://registry.opendata.aws/sentinel-2-l2a-cogs/) | Copernicus Sentinel data, free and open | A | Contains modified Copernicus Sentinel data 2025 | `s2` |
| [© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium](https://esa-worldcover.org/en/data-access) | CC BY 4.0 | A | © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium | the base map and the credits line |
| [Harta geologica a Romaniei 1:1.000.000 (Institutul Geologic al Romaniei, 1978; Sandulescu, Krautner et al.), data.gov.ro](https://data.gov.ro/dataset/harta-geologica-a-romaniei-scara-1-1-000-000) | CC BY 4.0 | A | Harta geologica a Romaniei 1:1.000.000 (Institutul Geologic al Romaniei, 1978; Sandulescu, Krautner et al.), data.gov.ro | `geology` |
| [Ortofoto 1:5000: MApN - Agentia de Informatii Geospatiale a Apararii, data.gov.ro](https://data.gov.ro/dataset/ortofotoplan-scara-1-5000-pentru-teritoriul-romaniei) | CC BY 4.0 | A | Ortofoto 1:5000: MApN - Agentia de Informatii Geospatiale a Apararii, data.gov.ro | `ortho` |
| [Roads: OpenStreetMap · noise: estimated by road class](https://www.openstreetmap.org/copyright) | Roads and railways ODbL-1.0; the noise levels are our estimate by road class, not a measurement | A | Roads: OpenStreetMap · noise: estimated by road class | the base map and the credits line |
| [OpenFreeMap](https://openfreemap.org) | see openfreemap.org | A | OpenFreeMap | the base map and the credits line |
| [(c) OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | ODbL-1.0 | A | © OpenStreetMap contributors, ODbL | `citywalls`, `crossings`, `districts`, `furniture`, `landmarks`, `missing-trees`, `noise`, `paving`, `transit`, `trees`, `water` |
| [© OpenStreetMap contributors, Overture Maps Foundation](https://docs.overturemaps.org/attribution/) | ODbL-1.0 (footprints and tags from OpenStreetMap); CDLA Permissive 2.0 (footprints detected from imagery) | A | Overture Maps Foundation | `buildings` |
| [Paving: modelled after my photos (illustrative); OpenStreetMap surface=sett](https://maptheclouds.com/) | CC BY 4.0; the OpenStreetMap part ODbL-1.0 | A | Paving: modeled after my photos (illustrative); OpenStreetMap surface=sett | the base map and the credits line |
| [Terrain Tiles (AWS Open Data). Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration](https://registry.opendata.aws/terrain-tiles/) | open data, attribution | A | Terrain: Copernicus, USGS, NOAA | `terrain` |

## Layers of the release archive

| Layer | Source | License | Size (MB) | Status |
|---|---|---|---:|---|
| `s2` | Copernicus Sentinel-2 L2A true colour (TCI), via Earth Search (Element84, AWS op | Copernicus Sentinel data, free and open (attribution: "Conta | 139.4 | in the archive |
| `ortho` | MApN, Agentia de Informatii Geospatiale a Apararii: Ortofotoplan 1:5000 (via the | CC-BY-4.0 | 57.3 | in the archive |
| `buildings` | Overture Maps Foundation, buildings, release 2026-10-21.0 | ODbL-1.0 (footprints and tags from OpenStreetMap); CDLA-Perm | 15.7 | in the archive |
| `terrain` | Mapterhorn (Copernicus GLO-30 at this zoom: DLR e.V. 2010-2014, Airbus Defence a | Copernicus full, free and open licence | 3.4 | in the archive |
| `flood-anar` | extents: ABA Somes-Tisa Open Data, "Hazard 10% / 1% / 0.1% - ciclul II" (INSPIRE | extents and depth CC BY 4.0 (tier A); depth by the written c | 2.9 | in the archive |
| `missing-trees` | Missing trees (exploratory model) on OpenStreetMap streets and trees (ODbL), the | ODbL-1.0, CC-BY-4.0 and CDLA-Permissive-2.0 (each source kee | 2.3 | in the archive |
| `noise` | OpenStreetMap roads, railways and runways; noise levels estimated by class (not  | ODbL-1.0 | 1.0 | in the archive |
| `trees` | OpenStreetMap (natural=tree) | ODbL-1.0 | 0.4 | in the archive |
| `transit` | OpenStreetMap (public transport routes) | ODbL-1.0 | 0.4 | in the archive |
| `flood` | Copernicus DEM GLO-30 (ESA) + OpenStreetMap rivers, coast and buildings; illustr | Copernicus DEM licence + ODbL-1.0 | 0.3 | in the archive |
| `water` | OpenStreetMap (waterways, culverts, water bodies) | ODbL-1.0 | 0.2 | in the archive |
| `furniture` | OpenStreetMap, amenity=bench / waste_basket, highway=traffic_signals, emergency= | ODbL-1.0 | 0.2 | in the archive |
| `geology` | Harta geologica a Romaniei 1:1.000.000 (IGR, 1978; Sandulescu, Krautner et al.), | CC BY 4.0 | 0.1 | in the archive |
| `paving` | OpenStreetMap paved areas (surface=sett / cobblestone / paving_stones) | ODbL-1.0 | 0.1 | in the archive |
| `crossings` | OpenStreetMap, highway=crossing with markings | ODbL-1.0 | 0.1 | in the archive |
| `districts` | OpenStreetMap district polygons (place=suburb / quarter / neighbourhood, admin_l | ODbL-1.0 | 0.0 | in the archive |
| `weather` | ANM Meteo Romania, Date deschise: daily climate stations 1871-2026 and hourly ob | CC BY 4.0 | 0.0 | in the archive |
| `landmarks` | OpenStreetMap, named landmarks | ODbL-1.0 | 0.0 | in the archive |
| `citywalls` | OpenStreetMap barrier=city_wall, historic=citywalls, historic=city_gate | ODbL-1.0 | 0.0 | in the archive |

## Layers that are not shipped

| Layer | License | Why |
|---|---|---|
| `historic-s-50k` | CC BY-SA 3.0 | cut: not used by the example stories |
| `noise-pa` | Not declared; reused under Law 179/2022 after a written requ | cut: not used by the example stories |
| `historic-s-100k` | CC BY-SA 3.0 | cut: not used by the example stories |
| `historic-pdt` | CC BY-SA 3.0 | cut: not used by the example stories |
| `ring` | CC BY 4.0; ODbL-1.0 (OSM, Overture) | cut: not used by the example stories |
| `historic-s-200k` | CC BY-SA 3.0 | cut: not used by the example stories |
| `historic-austria-200k` | CC BY-SA 3.0 | cut: not used by the example stories |
| `mobility-day` | ODbL-1.0 (OpenStreetMap); CC BY 4.0 (Eurostat GISCO census g | cut: not used by the example stories |
| `pavaj` | ODbL-1.0 | cut: not used by the example stories |
| `play` | ODbL-1.0; GHS-POP CC BY 4.0 | cut: not used by the example stories |
| `fires` | NASA open data, attribution | cut: not used by the example stories |
| `blocks` | ODbL-1.0 | cut: not used by the example stories |
| `trees-canopy` | CC-BY-4.0 | cut: not used by the example stories |
| `context` | public domain (NASA) | cut: not used by the example stories |
| `uat-noon` | CC BY 4.0 (ANCPI, INS) | cut: not used by the example stories |
| `smell-green` | ODbL-1.0 (OSM); Open-Meteo CC BY 4.0 (non-commercial on the  | cut: not used by the example stories |
| `geomorph` | Copernicus DEM licence (free, attribution); CC BY 4.0 (IGR m | cut: not used by the example stories |
| `transit-schematic` | the data keeps its own licence (ODbL / MTA terms); LOOM is G | cut: not used by the example stories |
| `historic-ah-75k` | CC0 | cut: not used by the example stories |
| `access-osm` | ODbL-1.0 (tier A) | cut: not used by the example stories |
| `landcover` | CC BY 4.0 | cut: not used by the example stories |
| `streets` | ODbL-1.0 | cut: not used by the example stories |
| `historic-judet-2022` | own work; OSM data ODbL-1.0 | cut: not used by the example stories |
| `rivers` | ODbL-1.0 (rivers); Copernicus DEM licence, free use with att | cut: not used by the example stories |
| `protected` | CC BY 4.0 | cut: not used by the example stories |
| `routing` | ODbL 1.0 (OpenStreetMap contributors); timetable: not stated | cut: not used by the example stories |
| `relief-light` | Copernicus DEM licence (free, attribution) | cut: not used by the example stories |
| `osm-then-now` | ODbL-1.0 | cut: not used by the example stories |
| `noise-bands` | ODbL-1.0 (derived from OpenStreetMap) | cut: not used by the example stories |
| `hiking-around` | ODbL-1.0 (OpenStreetMap); Copernicus DEM: free use with attr | cut: not used by the example stories |
| `trail-bands` | ODbL-1.0 | cut: not used by the example stories |
| `osm-things` | ODbL-1.0 | cut: not used by the example stories |
| `urban-expansion` | CC BY 4.0 (JRC GHSL; ANCPI units CC BY 4.0) | cut: not used by the example stories |
| `noise-grid` | ODbL-1.0 (as the layers) | cut: not used by the example stories |
| `budget_neighbors` | budget: A, conditioned on the operator's written agreement o | cut: not used by the example stories |
| `d3-areas` | ISC (d3-geo); boundaries CC BY 4.0 (ANCPI) | cut: not used by the example stories |
| `names` | ODbL-1.0 | cut: not used by the example stories |
| `flood-walls` | CC BY 4.0 (tier A), written clarification of ABA Somes-Tisa, | cut: not used by the example stories |
| `services` | ODbL-1.0; GHS-POP CC BY 4.0 | cut: not used by the example stories |
| `utopia` | ODbL-1.0 | cut: not used by the example stories |
| `noise-agree` | ODbL-1.0 (our streets); the official bands are not redistrib | cut: not used by the example stories |
| `growth` | CC BY 4.0 | cut: not used by the example stories |
| `isovist` | ODbL-1.0 | cut: not used by the example stories |
| `hex-pop` | CC BY 4.0 | cut: not used by the example stories |
| `lst` | public domain (USGS) | cut: not used by the example stories |
| `scan-flags` | as its sources (Overture ODbL; photographs CC BY-SA, see bui | cut: not used by the example stories |
| `shops` | ODbL-1.0 | cut: not used by the example stories |
| `park-access` | ODbL-1.0; GHS-POP CC BY 4.0 | cut: not used by the example stories |
| `green` | ODbL-1.0 | cut: not used by the example stories |
| `food-access` | ODbL-1.0; GHS-POP CC BY 4.0 | cut: not used by the example stories |
| `flood-scene` | extents and depth (WCS) CC BY 4.0, ABA Somes-Tisa written re | cut: not used by the example stories |
| `pois` | ODbL-1.0 | cut: not used by the example stories |
| `species` | per record: CC0 1.0 / CC BY 4.0 (level A) and CC BY-NC 4.0 ( | cut: not used by the example stories |
| `reach` | ODbL-1.0; GHS-POP CC BY 4.0 | cut: not used by the example stories |
| `ride` | own data | cut: not used by the example stories |
| `buy-places` | ODbL-1.0 | cut: not used by the example stories |
| `growth-rings` | CC BY 4.0 | cut: not used by the example stories |
| `density` | ODbL-1.0 | cut: not used by the example stories |
| `clouds` | CC BY 4.0, free API for non-commercial use | cut: not used by the example stories |
| `hex` | ODbL-1.0 | cut: not used by the example stories |
| `smells` | per record: CC0 / CC BY 4.0 (level A), CC BY-NC 4.0 (level B | cut: not used by the example stories |
| `dish-places` | ODbL-1.0 | cut: not used by the example stories |
| `streams` | Copernicus DEM licence (free, attribution); ODbL for the com | cut: not used by the example stories |
| `uat_graph` | borders CC BY 4.0 (ANCPI AU 20250324, geo-spatial.org lau_li | cut: not used by the example stories |
| `light-vs-mapped` | CC BY 4.0 (night light), ODbL-1.0 (OpenStreetMap) | cut: not used by the example stories |
| `lamps` | ODbL-1.0 | cut: not used by the example stories |
| `gazetteer` | ODbL-1.0 | cut: not used by the example stories |
| `culture` | ODbL-1.0 | cut: not used by the example stories |
| `power` | ODbL-1.0 (OSM); PVGIS free use with attribution; CC BY 4.0 ( | cut: not used by the example stories |
| `street-index` | ODbL-1.0 | cut: not used by the example stories |
| `terrain-coverage` | per source (Copernicus GLO-30 free and open; LAKI II OGL-ROU | cut: not used by the example stories |
| `viewshed` | free use with attribution (Copernicus DEM; Terrain Tiles: it | cut: not used by the example stories |
| `census-grid` | Eurostat: reuse with attribution, (c) European Union; GHS-PO | cut: not used by the example stories |
| `routes` | Eurostat: CC BY 4.0; OurAirports: public domain | cut: not used by the example stories |
| `cyclelanes` | ODbL-1.0 | cut: not used by the example stories |
| `bridges` | ODbL-1.0 | cut: not used by the example stories |
| `census-age` | Eurostat: reuse with the source, (c) European Union; shares  | cut: not used by the example stories |
| `taste` | ODbL-1.0 | cut: not used by the example stories |
| `waterlines` | ODbL-1.0 | cut: not used by the example stories |
| `subunits` | ODbL-1.0 | cut: not used by the example stories |
| `petitions` | declic.ro CC BY-NC-ND 4.0 and the written agreement of Decli | cut: not used by the example stories |
| `green_districts` | ODbL-1.0 | cut: not used by the example stories |
| `weather-grid` | CC BY 4.0 | cut: not used by the example stories |
| `knots` | ODbL-1.0 | cut: not used by the example stories |
| `budget_cities` | budget: A, conditioned on the operator's written agreement o | cut: not used by the example stories |
| `field-details` | own data | cut: not used by the example stories |
| `wind-flow-summer` | Open-Meteo archive, ERA5 reanalysis, CC BY 4.0; free API is  | cut: not used by the example stories |
| `wind-flow-spring` | Open-Meteo archive, ERA5 reanalysis, CC BY 4.0; free API is  | cut: not used by the example stories |
| `wind-flow-flowers` | Open-Meteo archive, ERA5 reanalysis, CC BY 4.0; free API is  | cut: not used by the example stories |
| `wind-flow-autumn` | Open-Meteo archive, ERA5 reanalysis, CC BY 4.0; free API is  | cut: not used by the example stories |
| `wind-flow-winter` | Open-Meteo archive, ERA5 reanalysis, CC BY 4.0; free API is  | cut: not used by the example stories |
| `geo-timeline` | CC BY 4.0 (IGR map); the stage texts are the project's own s | cut: not used by the example stories |
| `satellites` | free to use, attribution (CelesTrak) | cut: not used by the example stories |
| `indoor` | ODbL-1.0 | cut: not used by the example stories |
| `boundary` | ODbL-1.0 | cut: not used by the example stories |
| `transit-lines` | ODbL-1.0 | cut: not used by the example stories |
| `school-walk` | ODbL-1.0 | cut: not used by the example stories |
| `zonal` | as the layers | cut: not used by the example stories |
| `stereo70-convergence` | computed, public domain (outline CC BY 4.0, ANCPI) | cut: not used by the example stories |
| `stereo70` | computed, public domain | cut: not used by the example stories |
| `walk` | ODbL-1.0 | cut: not used by the example stories |
| `route` | ODbL-1.0 | cut: not used by the example stories |
| `street-axes` | ODbL-1.0 | cut: not used by the example stories |
| `canal` | ODbL-1.0 | cut: not used by the example stories |
| `air` | ODbL-1.0 / CC BY 4.0 | cut: not used by the example stories |
| `vrancea` | public domain (US Government) | cut: not used by the example stories |
| `district_sources` | ODbL-1.0 (c) OpenStreetMap contributors; CDLA-Permissive-2.0 | cut: not used by the example stories |
| `osm_history` | ODbL 1.0 (c) OpenStreetMap contributors | cut: not used by the example stories |
| `peaks` | ODbL-1.0 | cut: not used by the example stories |
| `mountains` | ODbL-1.0 | cut: not used by the example stories |
| `hero-roof` | ODbL-1.0 (OSM); PVGIS free use with attribution; Eurostat fr | cut: not used by the example stories |
| `stereo70-precision` | computed, public domain | cut: not used by the example stories |
| `weather-forecast` | CC BY 4.0, free API for non-commercial use (ECMWF CC BY 4.0, | cut: not used by the example stories |
| `culture-festivals` | facts; venues ODbL-1.0 | cut: not used by the example stories |
| `budget_chapters` | - | cut: not used by the example stories |
| `fog-air` | IEM ASOS archive: terms to confirm, treated as tier B; Open- | cut: not used by the example stories |
| `stadiums` | ODbL-1.0 | cut: not used by the example stories |
| `lst-districts` | public domain (USGS) | cut: not used by the example stories |
| `budget` | - | cut: not used by the example stories |
| `tour-zones` | ODbL-1.0 (OpenStreetMap); Copernicus DEM: free use with attr | cut: not used by the example stories |
| `parking-check` | CC BY 4.0 (city hall); ODbL-1.0 (OSM) | cut: not used by the example stories |
| `flights` | ODbL-1.0 | cut: not used by the example stories |
| `neighbours` | ODbL-1.0 | cut: not used by the example stories |
| `data-check` | ODbL-1.0 | cut: not used by the example stories |
| `protected_labels` | CC BY 4.0 | cut: not used by the example stories |
| `flagpoles` | ODbL-1.0 | cut: not used by the example stories |
| `flights-low` | ODbL-1.0 | cut: not used by the example stories |
| `chimneys` | ODbL-1.0 | cut: not used by the example stories |
| `lamps-coverage` | ODbL-1.0 | cut: not used by the example stories |
| `helipads` | ODbL-1.0 | cut: not used by the example stories |
| `wind` | CC BY 4.0 | cut: not used by the example stories |
| `scale` | n/a (own calculation) | cut: not used by the example stories |
| `weather-warnings` | CC BY 4.0 | cut: not used by the example stories |
| `vedute` | Public domain | cut: not used by the example stories |
| `census` | citare cu sursa (INS); termenii de reutilizare de confirmat | cut: not used by the example stories |
| `facts` | as the boundary and the terrain | cut: not used by the example stories |
| `heat-equity` | CC BY 4.0 (WorldCover); public domain (Landsat) | cut: not used by the example stories |
| `desert` | ODbL-1.0; GHS-POP CC BY 4.0 | cut: not used by the example stories |
| `water-life` | per record: CC0 / CC BY 4.0 / CC BY-NC 4.0 (public profile); | cut: not used by the example stories |
| `wsf` | CC BY 4.0 | cut: not used by the example stories |
| `smod` | CC BY 4.0 | cut: not used by the example stories |
| `tallest` | ODbL-1.0 (OSM) | cut: not used by the example stories |
| `admin` | CC BY 4.0 | cut: not used by the example stories |
| `silhouette` | Copernicus DEM licence, free use with attribution | cut: not used by the example stories |
| `requests` | - | cut: not used by the example stories |
| `hex-relief` | Terrain Tiles attribution (Copernicus, USGS, NOAA and others | cut: not used by the example stories |
| `particles` | CC-BY-4.0 (photo, canopy); Copernicus (GLO-30); ODbL-1.0 (fo | cut: not used by the example stories |
| `particles-sfm` | CC-BY-SA-4.0 (share-alike on what is derived: a layer of its | cut: not used by the example stories |
| `traffic-nodes` | our own model on ODbL-1.0 data | cut: not used by the example stories |
| `traffic-study` | our own model on ODbL-1.0 data | cut: not used by the example stories |
| `activities` | ODbL-1.0 (OSM); climbing sectors: own data | cut: not used by the example stories |
| `budget-cities` | budget: A, conditioned on the operator's written agreement o | cut: not used by the example stories |
| `budget-neighbors` | budget: A, conditioned on the operator's written agreement o | cut: not used by the example stories |
| `expansion` | CC BY 4.0 (JRC GHSL; ANCPI units CC BY 4.0) | cut: not used by the example stories |
| `green-districts` | ODbL-1.0 | cut: not used by the example stories |
| `hiking` | ODbL-1.0 (OpenStreetMap); Copernicus DEM: free use with attr | cut: not used by the example stories |
| `historic` | CC BY-SA 3.0 | cut: not used by the example stories |
| `historic-2022` | own work; OSM data ODbL-1.0 | cut: not used by the example stories |
| `limite-2011` | CC BY 4.0 | cut: not used by the example stories |
| `moto-roads` | ODbL-1.0 | cut: not used by the example stories |
| `ortho-mapn` | CC-BY-4.0 | cut: not used by the example stories |
| `protected-areas` | CC BY 4.0 | cut: not used by the example stories |
| `section-chei-line` | OGL-ROU-1.0 | cut: not used by the example stories |
| `ski` | ODbL-1.0 | cut: not used by the example stories |
| `species-hex-a` | CC0 1.0 / CC BY 4.0, per record | cut: not used by the example stories |
| `tour-admin` | CC BY 4.0 | cut: not used by the example stories |
| `tour-labels` | ODbL-1.0 | cut: not used by the example stories |
| `tour-sights` | ODbL-1.0 | cut: not used by the example stories |
| `walk-iso-areas` | ODbL-1.0 | cut: not used by the example stories |
