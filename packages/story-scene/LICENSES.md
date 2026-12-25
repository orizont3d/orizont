# Licences of this package

The package is Apache-2.0 (`LICENSE`), except the examples' own place files, which are MIT. The story page's layout
(the card column, Story and Video, "Layers and legend") is the story library's own (`@orizont3d/maplibre-story` 0.1.0,
MIT, its `layout/`), vendored in `vendor/maplibre-story/layout/`; it carries no React, Three or engine import. Each file says its
licence in its first lines (`SPDX-License-Identifier`); `src/licences.test.ts` checks it against this table.

| File | Licence | What it is |
| --- | --- | --- |
| `src/page/place-style.js` | MIT | the examples' own: the place's quiet base map |
| `src/page/popup.js` | MIT | the examples' own: the name of what is under a click |
| `src/page/page-overrides.json` | MIT | the examples' own: the page's changes over the stories' source (JSON has no comment: listed here) |
| `src/page/card-panels.js` | Apache-2.0 | the video's panels with data, drawn in the step's card |
| `src/page/day-drawings.js` | Apache-2.0 | - |
| `src/page/day-drawings.d.ts` | Apache-2.0 | its types |
| `src/page/scene-plugs.js` | Apache-2.0 | the scene's plugs of the page (the two above), the one set each host passes `openStoryPage` |
| `src/page/place.ts`, `src/page/scene-plugs.d.ts` | Apache-2.0 | the app's loading of a story and its types |
| `src/scene/*` | Apache-2.0 | the scene engine (`host.tsx`, `story-overlay.ts`, `step-chart.tsx`, `dem.ts`, `reading-clip.ts`, the types) |
| `vendor/maplibre-story/*` | MIT | the story library and its story page layout (`layout/`), vendored (its own `LICENSE`) |

The layout imports no Apache-2.0 file: the page takes the drawing as plugs (`openStoryPage({ ..., panels, drawings })`),
which each host passes from `scene-plugs.js`; the test checks it.

## MIT License

Copyright (c) 2026 Alexa Cristina (MapTheClouds)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
