# @orizont3d/maplibre-story, vendored

The story library's browser files (`*.js`), `page.css` and its story page layout (`layout/`, 0.1.0 with the legend symbols by geometry: the page, the legend
box, the shared settings, their look and types), the same bytes as the Map Stories examples' own copy
(`maplibre-story-examples/vendor/maplibre-story/`, written there by their `tools/vendor.sh` from the library's build),
with the library's `LICENSE` (MIT). The recording tools (`record/`) are not copied: the app does not record from the
page. `packages/story-scene/src/parity.test.ts` holds every file here to the examples' copy, byte for byte.

Never edit these files here: a change goes into the library, the examples vendor it again, then:

    E=../maplibre-story-examples   # the examples' checkout
    cp "$E"/vendor/maplibre-story/*.js "$E"/vendor/maplibre-story/page.css packages/story-scene/vendor/maplibre-story/
    rm -rf packages/story-scene/vendor/maplibre-story/layout && cp -r "$E"/vendor/maplibre-story/layout packages/story-scene/vendor/maplibre-story/
