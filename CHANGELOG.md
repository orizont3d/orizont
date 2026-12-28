# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html); each release is tagged `vX.Y.Z`.

## [Unreleased]

### Added

- A story read by scrolling opens and ends as its video does: the flight from and to the globe, and the end card after
  the last step (the end card alone under reduced motion).
- With the 3D map on, the ground stands at its real heights wherever the place has elevation tiles, picked points
  included; the Terrain layer's row says so while the layer is off.
- An app of your own can use a checkout of this repository as its engine: `createViewerConfig`, `createVitestConfig` and
  `tsconfig.base.json` take its plugins, packages, content folders and pages, its pieces fill the viewer's slots, and its hosts and the evidence of
  its sources come from its own files (`docs/EXTENDING.md`).

- The stories of a series end with the ring of its days around the globe (`stories/series/`), in Story and in the Video,
  and with whose work the day's map is inspired by.

### Changed

- The ending no longer gives a count of features and the amount of data fetched; the sources stay.
- In Story the ending is centered on the page, not on the part right of the panel.
- A downloaded table without a name of its own is `table.csv`, and the copy of an account's data `account-<date>.json`.

### Security

- Hardened the handling of untrusted text: the `?off=` address parameter can no longer write into shared object
  prototypes, story stat keys, text marks and coordinate system names are read in linear time on any input, nested tags
  are fully removed from annotation text, and Markdown source sheets escape backslashes.

## [0.1.0] - 2026-12-25

First public release.

### Added

- A MapLibre GL JS and Three.js viewer for one place, with 3D layers, themes and a legend for every layer, each with a
  list or table view of the same numbers.
- A start globe that opens a place, and the place's list of stories.
- Map stories in two readings of the same steps: Story (a scrolled page, each step a card over the map, with its chart and
  a "Layers and legend" box) and Video (the steps played in time), from the story library
  [maplibre-story](https://github.com/orizont3d/maplibre-story).
- Layers as modules (`modules/<id>/index.ts`): each names the data it needs and the sources it credits; a module whose
  data is missing is not offered.
- Stories as JSON (`stories/`, checked against `schemas/story.schema.json`): steps, texts in English and Romanian,
  a camera for each step.
- A library of map effects and looks, off by default, that a story turns on step by step.
- Sign in (email and password, or Google) to keep your own map files, through an accounts service run separately; the
  app works without it.
- Your own data on the map: open a GeoJSON, CSV or GPX file in the browser, nothing is uploaded.
- A story generator that drafts a story from a place's data, off by default.
- Keyboard use, a list alternative for every map view, reduced motion and English and Romanian texts throughout.
- One complete example on open data: Cluj-Napoca and its example stories.
- Documentation: quick start, adding a city, adding a module, writing a story, data sources and attribution, security
  policy, contributing guide.

[Unreleased]: https://github.com/orizont3d/orizont/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/orizont3d/orizont/releases/tag/v0.1.0
