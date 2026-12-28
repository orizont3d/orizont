# @od/story-scene

The Map Stories examples' story page and scene engine, the same component for the examples and for OpenCity.

## The rule

From the moment a day opens, OpenCity and the examples run the same files, this package's. OpenCity may differ from the
examples ONLY in:

1. the loading interface (how a story loads: its loading line, the story and place read from the app's content);
2. the stories list (OpenCity keeps its own list and picker);
3. the header (the app's top bar).

Everything else (the page, the step cards, the chart, the panels, the legend box, the controls, Story and Video, the
map's drawing and clock, the phone layouts, Escape and the keys) is this package's code, which the examples vendor.
A difference outside the three is a bug: it is fixed here, in the one copy, and both hosts take it.
`src/parity.test.ts` enforces it: both hosts import this package's files.

## What is here (the one copy)

- `src/scene/`: the scene engine: `host.tsx` (`mountScene(container, { id, lang })`: its own MapLibre map, the step's
  theme, layers, effects, light and 3D, the reading's clock, the years, the holds, its Video with the clip),
  `story-overlay.ts`, `step-chart.tsx`, `reading-clip.ts`, `dem.ts`, `virtual.d.ts`. The app bundles them from here;
  the examples' engine (`maplibre-story-scene`, which keeps only its `build.mts`) builds this `host.tsx` and records the
  files it was built from (`dist/SOURCE.json`). `host.d.ts` gives the app its types (the app imports `host.tsx`
  through it); the engine's files are held to the app's type settings like the rest (`apps/viewer/tsconfig.app.json`).
- The story page layout is the story library's own since 0.1.0 (`@orizont3d/maplibre-story/layout/`, vendored in
  `vendor/maplibre-story/layout/`): `story-page.js` (`openStoryPage({ scene, raw, place, lang, backHref, panels,
  drawings })`, the page once the scene is mounted: the steps, their cards, the holds, the charts, the legend box, Story
  and Video), `legend.js`, `story-settings.js` (the steps and the panels a reader sees) and `story.css`, each with its
  types. `panels` and `drawings` are the scene's plugs that fill the cards: the layout (MIT) imports no drawing code,
  each host passes `scenePlugs` (`src/page/scene-plugs.js`, Apache-2.0: `card-panels.js`, `day-drawings.js`). `backHref:
  false`: the host has its own way back (the app's header), the page shows none. With `place-style.js`, `popup.js` and
  `page-overrides.json`, the examples vendor the plugs byte for byte (`vendor/story-page/`, their `tools/vendor.sh` with
  `STORY_SCENE_DIR` set to this folder).
- `vendor/maplibre-story/`: the story library as the examples vendor it, byte for byte (`VENDOR.md`).
- The app's loading of a story (the first allowed difference): `src/format.ts` (`storyToPage`, the story file as the
  examples' build writes it; `format.test.ts` compares every published story with the examples' built file) and
  `src/page/place.ts` (the page's place, the examples' `layers.json`, from the app's modules).
- `src/reading-clock.ts`: the old Story's reading clock (`ui/PlayStory.tsx`), until the switch below becomes the default.

A change to the page or the scene is made here, then the examples vendor it again (`tools/vendor.sh`, and the engine's
`npm run build` before it); the gate fails until they do.

## How each host opens a day

The examples (`story.html`): their loading (the story and `layers.json` from their files, their error line), then
`mountScene` and the page. The app: a day's link (`?story=<id>`) opens a page of its own (no app, no app map: two WebGL
maps never run together), its loading line, the story and place from the app's content, then the same `mountScene` and
`openStoryPage`; the link keeps `story`, `s` (the step, from 1), `l` and the switches; "Stories" goes back to the app's
list at the story's place. A day opened from the app's list goes there too (`app/use-story-page-nav.ts`).

The step in the link is one convention in both hosts: `s` from 1 and the story library's own `#step-N` (also from 1),
which opens the page on its step without the flight from the first. The examples' `story.html` reads `s` the same way
and writes it as the reader moves.

The app's header (the third allowed difference, `app/story-page-header.css` and `storyHeader` in the route): a 44 px
bar with "← Stories" / "← Povești" (the way back) and the brand; the page's body becomes the box its fixed parts sit
in, under the header (layout containment), so the page's layout is the examples' unchanged; in the Video the header
steps aside and the page has the whole window. The header is the app's only way back (`backHref: false`); the
examples keep the page's own "Stories" link.

## The step, the year and the cards' surface

- The step follows the reader's own scroll: the step whose place on the scroll the map is at (the page's own scroll
  map, `readingAt`) is the step of the dots, the counter, the map and the link; the end of the scroll is the last step,
  its top the first (`story-page.js`, `followsScroll`). The library's middle-band observer alone missed a short last
  card resting at 78 % of the height: "05 / 06" under the "Step 6 of 6" card.
- One engine for Story and Video: both draw a step from the same description (`core/render-step.ts`) with the same code
  (`ui/clip-overlay/draw-clip-frame.ts`). `core/step-elements.ts` names every element and where Story puts it: `map` (over
  the map), `card` (its own canvas in the step's card, `story-overlay.ts`, with its words for a screen reader), `text` (the
  card's words), `place` (the page draws it: it needs a picture's text, a player's or a question's controls), `legend`,
  `page`. A panel's size in the card is measured over its whole step (`ui/clip-overlay/story-dock.ts`), so nothing moves
  while it plays; it stays as it was at 95 % of the step, before the Video's panel leaves the frame.
- A clip's frame rules are fields of its story (`clip.sourcePlural`, `sourceClear`, `lineTall`, `lineClear`, `scaleLine`,
  `northWhen`), each with one default for every story (`core/frame-rules.ts`), never read from the story's day.
- The gates, from `apps/viewer`: `npm run check:stories` checks this checkout's stories (each legend symbol follows its
  layer's geometry; every element of the Video has its renderer in Story, an approved exception or a listed gap:
  `story-parity.json`). `story-same-elements.test.ts` holds both modes to the same elements at 0, 0.5 and 1 of each step.
- The video's card: the page's cards (the step cards, the story's header card, the legend box, the phone sheet, the
  buttons and the dots) and the app's header take the colours the video's cards take for the step's theme: the scene
  writes them on the page (`host.tsx`, `ui/clip-theme.ts clipCardVars`: `--clip-card-bg`, its glass; `-text`,
  `-muted`, `-key`, held at AA over it; `-line`) and `examples.css` derives every `--sp-*` token from them; without
  them the same from the theme's own variables (its panel at the 90 % glass, its text, its muted text and key pulled
  toward the text until AA). The edge is the video card's (`ui/clip-card.ts CARD_SHAPE`, in em of the card's text: 1
  px and 8 px at 16 px), the shadow the video panels' (`timewalk-panels.ts PANEL_SHADOW`). The canvas reads only the
  theme: the page's tokens come from the video's, never the reverse.
- The reading's map draws none of the video's scale (`mapClipOf` sets `fx.scaleBar: false`: left out it was on, a big
  "1 km" beside the page's own), its source row, north and brand.
- The step follows the reader's scroll alone while it lasts: a step the library's observer sets meanwhile is put back
  at once and the list is not moved to its card; the cards' places come from `cardRest`, `cardGap`, `stepHold` and
  `scrollGeo`, which the layout and the test share.

## The opening and the ending

- Story opens and ends as the Video. After the last step the scroll reads the ending (`scene.endingSeconds`,
  `scene.end(share)`): the cards go, the map flies out to the globe and the end card stands; scrolling up gives the view
  back. A story that opens on the globe starts there. The map's side is `ui/clip-overlay/clip-end-view.ts`, the end card
  `prepare-clip-end.ts`, both the Video's own; the end card's scene is made only when the reader nears it.
- Under reduced motion there is no flight: the settled end card.
- The fly-out's length, the last line, the country's outline and the ending itself are fields of `clip` (`endingFly`,
  `lineOut`, `border`, `ending`), each with one default for every story.
- `npm run check:stories` fails on a Video element Story does not draw. `--here=<folder>` checks other stories,
  `--also=<folder>` reads another checkout's sources too.

## No sentence twice in one card

When they share a sentence the card read it twice. `story-page.js` `cardTexts` now gives the library each step's body
without a sentence the card already shows: its title, its lead, an earlier sentence of the body, compared without case,
spaces, quotes or the end's punctuation. A body with nothing left is no body. The story's texts do not change (display
only); both hosts open a day through `openStoryPage`, so both show it. `src/card-text.test.ts` checks every story the
page opens, in English and in Romanian, and prints the steps where a sentence was left out.

## The start globe and its ring of the 30 days

The globe and the ring already existed in the app, so they were MOVED here unchanged (only their imports changed), one
copy for both:

- `src/start/globe-start/`: the start globe (`StartGlobe.tsx`, `engine.ts`, its poster, scene, shaders, the clip
  ending's still, the city labels, the click on the globe), from `apps/viewer/src/globe-start/`;
- `src/start/ui/StartRing.tsx` + `start-ring.css`: the ring of the 30 days around it (one tab stop, the arrows along
  the days), from `apps/viewer/src/ui/`;
- `src/start/core/end-card.ts` (`ringAt`, the clips' ending's ring) and `start-ring-layout.ts` (the cards sized by
  depth, never overlapping, clear of the credit and the signature), from `apps/viewer/src/core/`.

The layout `start/{globe-start,ui,core}` keeps the imports between them as they were; what stays in the app is
imported as `@orizont3d/viewer/...`, as `scene/host.tsx` does. The app's start screen (`app/lazy-views.ts`,
`HomeScreen.tsx`) and the clip's ending (`ui/end-card-draw.ts`, which stays in the app with `core/ending.ts`) import
them from here.

One addition since the move: `StartGlobe` takes an optional `start` point, the view it opens on (the Atlantic,
`START_VIEW`, without one; read once).

## The steps a reader sees: the Video's

A step the Video leaves out (`clip: false`) is a Story-only step: it stays in the story file, hidden (no card, no dot,
not counted in "Step X of N", no `s=` link to it, its layers and camera never run) until it is checked and listed in
`@orizont3d/maplibre-story/layout/story-settings.js` (`SHOWN_STORY_ONLY`, per story: `{ step: "<its English title, else
its English text's first sentence>", date: "YYYY-MM-DD" }`, `nth` for two of one name). The list starts empty. That file
is the stories' shared settings, one copy (the examples vendor it).

- The scene engine decides: `mountScene` shows the steps of the rule (`allSteps`: every one) and says so (`shown`: the
  rule, how many steps it was given, the ones it shows); its Host runs the reading and the Video on those steps only.
- The page follows it (`story-page.js` `pageSteps`): the same steps, so its step i is the scene's. An engine built
  before the rule shows every step; the page then shows them all too (and the examples' check fails, below).
- The app gives `allSteps` only in a dev build, for `?all-steps=1` (`apps/viewer/src/core/all-steps.ts`); the public
  bundle holds none of it. Its list of stories counts the steps shown.
- Gates: `check:public` (`apps/viewer/scripts/check-public-steps.mts`, the public cut applied) and the examples'
  `tools/check.mjs` run `shownStepsProblems`: a Story-only step shown without its check, a check that names no step or
  has no date, fail; the public bundle must carry the rule and not the dev link; the examples' engine must carry it.
- The table of each story's steps (in Story, in the Video, the Story-only ones), for the day-by-day check: from
  `apps/viewer`, `npx vite-node scripts/check-public-steps.mts --table`.

## Licences

Apache-2.0 (`LICENSE`), except the page's layout, MIT (it goes to the story library): `LICENSES.md` has the table and
the MIT text; each file says its licence in its first lines (`src/licences.test.ts` checks both, that the MIT files
import nothing of React, Three or the engine, and no Apache-2.0 file: the drawing comes in as plugs).

The app's dev server serves the place files the page reads beside itself (`places/<place>/vedute.json`,
`photos-<day>.json`; `apps/viewer/scripts/story-page-files.ts`) and the data files at `/data` as before.

## Tests

- `src/story-page.test.ts`: the step at the scroll's end, top, holds and between cards; the guards; the card's year;
  every built story, with short, mixed and tall cards on a wide window and a phone: each card at rest and with its
  middle at the window's middle is the step.
- `src/shown-steps.test.ts`: the steps of the rule, a check that shows a step, `nth`, the gate's failures, the page
  following its scene (and every step with an engine without the rule), a hidden step with no card, dot or count.
- The start globe's own tests moved with it (`src/start/**/*.test.*`).
- `src/overlay-clip.test.ts`: the year counter and the scale off on the reading's map, for every story.
- `src/card-colors.test.ts`: the page card is the video card (fill, text, muted, key, line, edge, shadow) and every text
  on it, the header's way back too, keeps AA, for every theme of the published stories; the old engine's fallback too.
- `src/licences.test.ts`: the licence of every file, `LICENSES.md`, the MIT files' imports (no Apache-2.0 file).

From `apps/viewer`: `npx vitest run ../../packages/story-scene src/app/story-page-route.test.ts`. The parity gate fails
in the private repository when the examples' folders are missing (`MAP_STORIES_EXAMPLES`, `MAP_STORIES_SCENE`, else
beside it in `~/suns/work/orizont3d`); the public copy, without them, skips. The app's style gates (the breakpoint scale,
the 12 px floor) leave the examples' files to this gate (`apps/viewer/src/core/examples-own.ts`).
