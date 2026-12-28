# Write a story

A story is one JSON file in `stories/`: a title, a place, a theme, and steps. Each step is a camera view, a duration and
a text in English and Romanian. The viewer finds every `stories/*.json` when it starts. You write no code.

The README has the shortest story (two steps, no layers). This guide writes a fuller one and explains the fields. The
format is `schemas/story.schema.json`.

## 1. The example

This story plays on the example place, Cluj-Napoca, and needs no data download. Save it as
`stories/lab-somes-cluj.json`:

```json
{
  "id": "lab-somes-cluj",
  "day": 0,
  "place": "cluj-napoca",
  "theme": "civic",
  "modules": [],
  "t": "2026-06-21T19:30",
  "title": {
    "en": "From the river to the center",
    "ro": "De la râu la centru"
  },
  "objective": {
    "en": "Three views of the city: the river, the valley, the center.",
    "ro": "Trei priveliști ale orașului: râul, valea, centrul."
  },
  "howToRead": [
    {
      "en": "The base map: streets, parks and water, from OpenStreetMap.",
      "ro": "Harta de bază: străzi, parcuri și apă, din OpenStreetMap."
    }
  ],
  "steps": [
    {
      "title": {
        "en": "The river",
        "ro": "Râul"
      },
      "cam": [
        23.5825,
        46.7722,
        15.6,
        62,
        62
      ],
      "duration": 7,
      "text": {
        "en": "The Someșul Mic, through the middle of the city.",
        "ro": "Someșul Mic, prin mijlocul orașului."
      }
    },
    {
      "title": {
        "en": "The ground",
        "ro": "Terenul"
      },
      "cam": [
        23.575,
        46.745,
        13.1,
        25,
        62
      ],
      "duration": 8,
      "modules": [
        "relief"
      ],
      "text": {
        "en": "The terrain turns on for this step only. A step's modules replace the story's.",
        "ro": "Terenul apare doar la acest pas. Modulele unui pas le înlocuiesc pe cele ale poveștii."
      }
    },
    {
      "title": {
        "en": "The center",
        "ro": "Centrul"
      },
      "cam": [
        23.59,
        46.77,
        14.2,
        -20,
        55
      ],
      "duration": 7,
      "text": {
        "en": "The center around St Michael's church, in the evening light.",
        "ro": "Centrul din jurul bisericii Sf. Mihail, în lumina serii."
      }
    }
  ]
}
```

From `apps/viewer/`, run `npm run dev` and open http://localhost:5173/?place=cluj-napoca&story=lab-somes-cluj.
Add `&l=ro` for the Romanian texts.

The test `apps/viewer/src/core/public-guides.test.ts` checks this block against the schema, the place, the theme and the
modules of the repository.

## 2. The story fields

These are required:

| Field | What it is |
|---|---|
| `id` | the file name without `.json`. Two forms: `lab-<slug>` (with `day` 0) or `<two digits>-<slug>` (with `day` 1 to 30) |
| `day` | `0` for a story outside a numbered series. A story with `day` 0 is opened by its link; it is not listed among the numbered days |
| `challenge` | a short label of the theme of the story |
| `place` | the `id` of a place in `places/` |
| `title`, `objective` | in English (`en`) and Romanian (`ro`) |
| `theme` | the folder name of a theme in `themes/` |
| `modules` | the module ids shown from the first step on; `[]` for none |
| `steps` | at least one step |

Useful optional fields:

| Field | What it is |
|---|---|
| `t` | the clock of the story, `YYYY-MM-DDTHH:MM`, in the place's time: the light and the sun follow it |
| `howToRead` | one line per visual channel ("color = ...", "height = ..."); it is also the text alternative of the map |
| `next` | what is missing or comes next, said plainly |
| `lang` | the language the story opens in when the link names none |

The schema describes every other field. Many of them serve the video side of the stories, which is not part of this
repository (see "What you cannot do yet").

## 3. The step fields

Each step needs three fields:

- `cam`: `[longitude, latitude, zoom, bearing, pitch]`. Pitch is 0 (from above) to 85.
- `duration`: seconds, at least 1.
- `text`: `{ "en": "...", "ro": "..." }`.

Optional, and often useful:

| Field | What it does |
|---|---|
| `title` | the short name of the step, in the step list and on the Next button |
| `modules` | the layers of this step; they replace the story's `modules` for the step |
| `theme` | the theme of this step |
| `t` | the clock of this step |
| `view` | `2d` (from above, flat), `2.5d` (tilted, flat terrain) or `3d` (the default) |
| `fly` | the seconds of the move into the step |
| `hold` | the camera keeps moving after it lands: `{ "bearing": -20 }` turns it 20 degrees over the step |
| `chapter` | a small label over the text, at most 56 characters |
| `epoch` | a year: the layers with epochs are cut at it |

The viewer adjusts the timing as it loads a story: a step lasts at least as long as its text takes to read, and the
camera moves stay within a speed limit. Your `duration` is a minimum, not an exact time.

## 4. Find the camera of a step

The address of the viewer always holds the view on screen. Move the map where you want the step, then copy the `cam`
value from the address bar: `cam=-73.96540,40.78290,13.80,0,45` gives
`"cam": [-73.9654, 40.7829, 13.8, 0, 45]`.

Keep every camera inside the place's `bbox`, so the place's layers have data under it.

## 5. Numbers from the data

A text can carry a number from the place's manifest (`docs/ADD-A-PLACE.md`, section 4): `{<source>.count}`, or
`{<source>.<stat>}` for a value of its `stats`. The viewer fills it when it loads the manifest. A value the manifest does
not have reads "-", never a made-up number. When the data is rebuilt, the text follows.

Write numbers this way rather than by hand. A number typed into a text is wrong the day the data changes.

## 6. Good stories

- One question per story, asked in the first step.
- One idea per step. Short sentences. The text is read while the camera moves.
- Say what the data cannot tell. If a layer is a model or an estimate, the text says so.
- Both languages say the same thing.
- Turn on only the layers the step talks about.

## 7. Check it

- `npm test` (from `apps/viewer/`) runs the unit tests.
- Play the story to the end, in both languages, with the keyboard only.
- With `prefers-reduced-motion` set in your system, the camera jumps instead of flying.

## A series of stories

`stories/series/days.json` lists the days of a series: the day, its theme and the `id` of its story. Beside it, `<day>.webp`
is the picture of each day. A story named in the list ends with the ring of days around the globe, in Story and in the
Video: the days up to its own with their pictures, the later ones with their number and theme. `inspired`, when a day has it, names
whose work its map took something from and what (`by`, `took` in English and Romanian), and is written under the day. A story that is not in the
list ends with its title.

## What you cannot do yet

- **No story editor.** You write the JSON by hand.
- **No video export.** The fields for clips (`clip`, `cover`, `board`, `sub` and others) are in the schema because the
  same files feed the video tools, which are not in this repository. The Video reads three of them: `clip.text: "short"`
  with each step's `short` lines (without them each step lasts as long as its full text takes to read), and
  `clip.music`. The tracks are not in this repository: put the file in a `music/` folder at its root to hear it with
  `npm run dev`; without it there is no sound button.
- **No validator command.** The schema is the reference; the test of this guide shows how to check a file with `ajv`.
