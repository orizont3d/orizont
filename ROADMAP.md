# Roadmap

This is a direction, not a promise. Dates move; the order is the point.

## Now: a core that others can use

- A viewer entry that loads one place and its stories without any code from outside this repository.
- The example place (`places/cluj-napoca/`) with its data reproducible from open sources (`docs/DATA.md`).
- Guides to [adding a place](docs/ADD-A-PLACE.md), [adding a module](docs/ADD-A-MODULE.md) and
  [writing a story](docs/WRITING-A-STORY.md), with [the architecture](ARCHITECTURE.md) and
  [an example page](examples/module-on-a-map/README.md) that uses the engine outside the viewer.
- A first release under Apache-2.0, with `ATTRIBUTION.md` generated from the files.

## Next

- More layer modules, each with its question, its list view and its limits written down.
- A story validator that explains its errors in words.
- Themes with a documented contract: what a theme may change, and what it may not (the colors of the data).

## Later

- Embedding a story in another page.
- A tested path from a municipality's own open data to a published place.
