# Modules

One folder per layer, exporting an `OdModule` (the contract is `app/src/core/module.ts`). A module answers one
question a resident would ask, draws it, and always has a list view with the same information. A place turns a module
on by listing its id in `place.json` -> `modules`; the module is offered only if the place has every source it
`requires`. Modules import types only from the core.
## The contract

| Field | Required | What it does |
|---|---|---|
| `id`, `title`, `question`, `appliesTo` | yes | identity; the question is shown first in the inspector |
| `credits(place)` | yes | keys of `place.credits` shown with the layer; two keys = a merged source ("COMUNITATE / LOCAL") |
| `layers(theme, variant)` | yes | MapLibre layers; ids are prefixed `od:` on the map |
| `legend(theme, variant)` | yes | swatches; `kind` (line / dashed / point / fill) is inferred from the layers when absent |
| `rows(features)` | yes | one row per object drawn on screen (deduplicated across tiles) |
| `listView(rows, lang)` | yes | the same information as a table (accessibility, D8) |
| `stats(rows)` | yes | the numbers "in view" |
| `story(stats, place, lang)` | yes | a sentence from the numbers, for the insight and screen readers |
| `unitTable` | no | several per-neighbourhood metrics from `subunits-stats.json` as one table of every neighbourhood in the inspector, with CSV |
| `fullList` | no | a JSON array next to the first source, every object drawn or not, as a table with CSV (`row` maps an item) |
| `distribution(rows, theme, lang)` | no | the share of each class in view: a stacked bar |
| `gradient(theme)` | no | a continuous scale with ticks and unit: a gradient legend |

## The checks: `modules/<id>/checks.ts`

Every module has a contract next to it (`defineChecks`, the type in `apps/viewer/src/core/module-checks.ts`): its
inputs (the place.json sources, required or optional, and the GeoJSON fields its layers read; the manifest entries and
the stats keys it reads; the fx families) and its outputs (the layer ids, the legend's size). `complete` = all declared;
`minimal` = the sources only, with a TODO (counted). A module without a checks.ts fails `core/module-checks.test.ts`; The checks run at load (a required file missing = "Data
unavailable" over the map, `ui/ModuleDataNotice.tsx`) and in the pre-play gate (domain `modules`,
`npm run check-modules -- --story <id>`).

## The modules

| Module | Question | Needs |
|---|---|---|
| `ape` | Where does water run through the city, and where does it run underneath? | `water` |
| `cladiri-3d` | How tall is the city, and where? | `buildings` |
| `cladiri-an` | When was the city built? | `buildings` with construction years |
| `cladiri-timewalk` | What does the map know about when the city was built? | `buildings` with the OSM year or period, `district_sources` (the dated buildings' whole footprints, `dated-buildings.geojson`) |
| `copaci` | How many trees does the city have, and which kinds? | `trees` (+ `trees-groups`) |
| `copaci-lipsa` | On which streets are trees missing the most, where the summer sun is strongest? (EXPLORATORY) | - |
| `crestere` | When was each patch of the city built? | `growth` (GHSL, global) |
| `energie` | Where does the power come from, and how much could the city make itself? | `power`, `buildings` |
| `hexagoane` | Where is the city densest, in trees, services and buildings? | `hex` |
| `acces-parc-9`, `acces-parc-8`, `acces-parc-7` | Who reaches a park in 10 minutes on foot, and what does the hexagon size change? (H3 cells of 0.11 / 0.74 / 5.2 km2; colour = the class of residents served, height = residents per km2; one group, built from `_shared/park-access.ts`; story-only) | `park-access` |
| `miros-verde` | What do we know about the smell of the woods around the city, and what do we only assume? (woods as a hypothesis, the wind's share per neighborhood, the gaps; story-only, like `miros`) | `smell-green` |
| `relief` | What does the city stand on? | `terrain` |
| `servicii` | Where do the services gather? | `pois` |
| `smod` | How urban is the place, by the European model? | `smod` (JRC GHS-SMOD 2025 1 km cells with the place's GHS-POP residents, `--steps smod`) |
| `sesizari-zgomot` | Where do people complain about noise? | `noise-reports` (the city's noise complaints) |
| `transport` | Where do the city lines run? | `transit` |
| `vreme` | How unusual is the weather right now, and how sure can we be? | `weather` (ANM stations, observations; optional `weather-warnings`; the 1 km grid band is in the story chart, a model) |
| `ziduri` | What is left of the city walls? | `citywalls` (OSM: the stretches of wall, the towers and bastions, the gates) |
| `step-free-stations` | Which subway stations can you reach without stairs? | `stations-ada` (MTA Subway Stations, NY State Open Data: one point per station, `ada` full / partial / none; partial = one direction only; elevator outages are not in the list) |
| `batimetrie` | What does the Earth look like under the water? | `terrain` (the open terrain tiles; ETOPO1 under the sea) |
| `frecventa` | Where do the most trains pass in a morning hour? | `segments` (the place's GTFS, 8:00-9:00 weekday, per stretch) |
| `extindere` | When was each patch of Cluj-Napoca, Florești, Baciu and Apahida built, in true hectares? | - |
| `paine-ursus` | Where could the smell of fresh bread come from? | - |
| `zgomot-oficial` | Where would the streets stay loud after the action plan? (official isophones) | `noise-pa` (not published) |
| `inundatii-oficiale` | Where does the Somes reach in a flood of 1 in 10, 1 in 100 or 1 in 1000 years, on the official maps? (ANAR hazard maps, scenarios, CC BY 4.0, tier A) | `flood-anar` (`--steps flood-anar`) |
| `vedere` | What can you see from here? | `viewshed` (+ `terrain` for the live view from any click) |
| `zboruri` | What crosses the sky over the city in a day? | `flights` (recorded ADS-B, anonymized daily) |
| `zgomot` | Where is the city loudest, and where is it quiet? | `noise` |
| `hazarde` | What was felt where I live, and what do I do now? | `quake` (USGS DYFI 10 km cells), optional `quake-points` (epicenters, 1986 ring, cities); place type `tara` |

Unknown values are never guessed: buildings without a height are drawn low and grey, outside the colour scale,
and the numbers say how much of the data is missing.

## Hazards (`hazarde`, M1a)

One earthquake as a hazard event, for a country-type place (`type: "tara"`, `places/romania`). The pipeline step
`hazard-quake` (`places/<id>/hazards/<event>.json` in, `data/<id>/hazard-<event>*.json` out) writes the event, the DYFI
cells, the points (agency epicenters, the 1986 reference with a 10 km marker ring, the cities with felt value and iasp91
times), the cities list and the manifest `quake` entry with three chart series (`magnitudes` dots, `traveltime`,
`vrancea50` radialTime). The module draws the cells as a fill by CDI on one amber ramp (dark or light by the theme's
ground, 3:1 or more at the drawn opacity, checked in `app/src/core/hazard-ramp.test.ts`), cells with fewer than 5
reports paler (uncertainty as transparency) with a full-opacity outline, the cities as filled (enough reports) or hollow
(few or none) circles labeled "Name, CDI (n reports)" / "too few reports" / "no reports", USGS epicenter solid and the
other agencies hollow. The list view and the full list carry every city: CDI, reports, distance, P, S and S minus P,
labeled "model: iasp91". Limits stated: DYFI is reports, not instruments; no reports is not no shaking; felt is not
damage. Note: the manifest entry is `quake` while the required source is `quake`, so the inspector's manifest card
does not find it; the story reads `{quake.*}` directly.

Seismograms (`pipeline/sources/hazard_waveforms.py`, form `traces`): what four stations of the Romanian Seismic Network (RO: VRI, BUC1, IASR, CJR) recorded,
fetched through EIDA (ObsPy routing) when the event config has `waveforms`, vertical component, mean and trend removed, bandpass 0.5-8 Hz, 20 Hz for the web,
`data/<id>/hazard-<event>-waves.json` and the `quake` series `seismograms`. Each trace is scaled to its own peak (amplitudes are not comparable; the true peak
in counts is in the table); the P and S ticks are iasp91 model times, not picks. A network failure keeps the previous file. Data tier C: Romanian Seismic Network
(RO), INFP, doi:10.7914/SN/RO, open access, license not stated; shown with that credit, to be confirmed with INFP before any commercial use.

Pure parts and tests: `app/src/core/quake-pulses.ts`, `felt-sparks.ts`, `wave-fronts.ts`, `hazard-fx.test.ts`.

What was felt is drawn as flat proportional circles (`feltSparks.circles`: area = reports, color = CDI, few reports
hollow, one appearance by distance). The waves step adds still geodesic distance rings every 100 km, each city's
distance in its label, and the chart's time line on the rings' clock (`waveFronts.rings`, `cityKm`, `chartCursor`).
