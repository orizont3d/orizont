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

Ahead of the library (to be moved there, then vendored again): `layout/story-page.js`, the scroll as the clip's clock
(`readingAt` gives a step's end whole and its start before the first card rests; a step opened by its number stands where
`scene.arrival` says its camera has arrived), the fields the scene draws in the cards itself (`scene.docked`); `layout/legend.js`,
the legend that comes later in a step (`fx.stepLegendAfter`); `layout/story-page.js` and `layout/story.css`, the ending
after the last step (`scene.endingSeconds`, `scene.end`); `layout/story-settings.js`, a panel's own `posted: false`.
