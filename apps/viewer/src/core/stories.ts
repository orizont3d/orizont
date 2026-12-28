import type { Lang } from './types';

export interface StoryStep {
  /** This step's camera offset keys, attached at load from the story's `tracks` (core/content.ts); never written in a story file. */
  camTrack?: import('./tracks').CamTrack;
  cam: [number, number, number, number, number];
  duration: number;
  text: Record<Lang, string>;
  /** Short name of the step (the step list, the Next button); the start of the text otherwise. */
  title?: Record<Lang, string>;
  /** Another place and projection for this step alone (the tour across scales: globe, region, city). */
  place?: string;
  projection?: 'globe' | 'mercator';
  /** Layers and theme for this step alone (the generated tours change them every step). */
  modules?: string[];
  theme?: string;
  /** Local time at the start of the step; with `t2`, the clock runs to it over the step (the light sweeps the scene). */
  t?: string;
  t2?: string;
  /** The clock slowing towards t2 (1 = even; k' = 1 - (1 - k)^tSlow). */
  tSlow?: number;
  /** Epoch shown during the step (layers with epochs cut at this year); `epochRun` grows through all epochs instead. */
  epoch?: number;
  epochRun?: boolean;
  /** Focus of the step (lng, lat): a warm halo on the ground, and the centre of the distance rings (km). */
  focus?: [number, number];
  /** The step's one object (F14): a building id, or lng/lat of a point inside it; lit in the theme's accent. */
  chosen?: string | [number, number];
  /** 2B: a ride offered from this step (a button over the map starts it at `at`): or the place's driving
   *  challenge, the car at its start gate with the clock armed. */
  ride?: { kind: 'bike'; at: [number, number] } | { kind: 'challenge' };
  /** A car of the hourly model followed along a street: the camera rides with it (core/follow.ts). */
  follow?: import('./follow').Follow;
  /** A small north-up orientation map on the frame, the ride drawn up to the followed point (ui/clip-minimap.ts). */
  miniMap?: import('./story-card-types').MiniMap;
  /** The elevation chart of the trail the step's walker follows (ui/clip-profile.ts). */
  elevation?: import('./story-card-types').StepProfile;
  /** E2: the camera keeps moving after it lands, by these amounts over the rest of the step (degrees, zoom levels;
   *  the clip only, a function of its time): a slow orbit, a push in, a rise. */
  hold?: { bearing?: number; zoom?: number; pitch?: number; /** Seconds of anticipation before the move: the
   *  camera gives back 4 % of its zoom the other way, then the move starts (a crane-down pulls back first). */ anticipate?: number;
    /** Seconds the camera stays still once landed before its own move. */ dwell?: number;
    /** Seconds at the step's end in which the camera eases 5 % closer and stops: the anticipation before the
     *  ending's fly-out (the last step only). */ windup?: number;
    /** Seconds the camera stays still on its move's end, MIN_HOLD at least. */ rest?: number };
  reversal?: string;
  /** The unit a race chart keeps and lights (its name), e.g. Borhanci. */
  chartFocus?: string;
  /** The step's chart drawn in the map's colors, over the series' own (ui/clip-overlay/prepare-charts.ts): `lit` the
   *  categories in the theme's accent, `ink` every bar in one data color, `barColors` each bar its class's color
   *  (outlined in `barStroke`). */
  chartStyle?: Pick<import('@orizont3d/data/manifest').Series, 'lit' | 'ink' | 'barColors' | 'barStroke'>;
  /** The race turning into the neighbourhoods' comparison (core/race-morph.ts). */
  chartMorph?: import('./race-morph').ChartMorph;
  /** The growth's epochs as one bar in the clip (ui/clip-overlay.ts drawEpochBar). */
  epochBar?: boolean;
  /** The stops' pulse and one mode's lines brought forward, on the clip's clock
   *  (core/line-focus.ts). */
  spotlight?: import('./line-focus').StepFocus;
  /** Seconds into the step before its card comes in (the clip and the Play preview; the first step only): the
   *  clip opens on the map alone. */
  cardAfter?: number;
  /** E1: the flight into this step rises to the story's overview, holds it, and comes down (the
   *  overview is a key); a flight whose overview would be only a little higher than its ends flies direct. */
  arc?: boolean;
  /** Seconds the overview of this step's flight is held. */
  apexHold?: number;
  /** The overview the flight holds on its way (set by the pacing, core/video-timeline.ts, never written by hand). */
  apex?: [number, number, number, number, number];
  /** Seconds of the counter-move before the flight into this step (4 % back along its path); a flight longer
   *  than 2 s has 0.35 s by default, `false` none. */
  anticipate?: number | false;
  /** E4: after landing, the camera travels through these views to the step's end (a centripetal Catmull-Rom curve
   *  from the step's own view); replaces `hold`. */
  path?: [number, number, number, number, number][];
  /** The camera caps scaled up for this step's own move only. */
  capsScale?: number;
  /** After landing, the camera travels this line (lng / lat, in the direction of travel), its centre `lead` metres
   *  ahead of the route ribbon's head, at the step's own zoom and pitch, `hold` turning it (core/along.ts); replaces
   *  `path`. `draft`: drawn by hand, to be replaced by the transit tiles' line (scripts/route-line.mts). */
  along?: { line: [number, number][]; lead?: number; ref?: string; draft?: boolean };
  /** The place sources this step stands on (`departures`, `segments`): while one is missing or its licence is
   *  not confirmed (place.json `sources.<id>.unconfirmed`), the step is played as `fallback` says (core/licence-gate.ts). */
  needs?: string[];
  fallback?: Partial<StoryStep>;
  /** In the clip, the schematic network grows out of the geographic one over the step (after landing). */
  morph?: boolean;
  /** The step's view: from above ('2d', flat), tilted with the buildings up ('2.5d'), or as always ('3d'). */
  view?: '2d' | '2.5d' | '3d';
  /** False: the step is in the scroll and the slides only, not in the clip (a 3-frame clip of a longer story). */
  clip?: boolean;
  /** The step as a storyboard panel: the shot number, the named camera move (M1-M10 of the series, or a fixed
   *  frame), the lens, the words burned on screen, the sound, the cut to the next shot, and how honest the frame
   *  is (measured, modelled, a scenario, or a mix). Read by `npm run storyboard`; the app ignores it. */
  board?: { shot: number; move: 'fix' | 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8' | 'M9' | 'M10'; lens: 'wide' | 'normal' | 'portrait' | 'tele' | 'plan'; onscreen?: Record<Lang, string>; sound?: string; transition: 'cut' | 'match' | 'fade' | 'fly'; honesty: 'measured' | 'modelled' | 'scenario' | 'mixed' };
  /** A terrain profile drawn by the step (two ends, lng / lat), opened with it. */
  profile?: [[number, number], [number, number]];
  /** The landing approach to the place's runway (8 km on its axis) drawn as a ribbon, `progress` 0-1 of it flown. */
  approach?: { progress: number };
  /** The real sky over the step's point at the story's hour (the stars, the Moon in its phase, the planets). */
  sky?: boolean;
  /** The place's walking tour (place.walk) opened with the step: its route, its stops, the simulated walk. */
  walk?: boolean;
  /** The step's short line(s) in a clip whose story asks for short text (`clip.text: 'short'`, core/short-lines.ts):
   *  each comes in `at` seconds into the step (evenly without), stays until the next one or `to`; numbers as
   *  {layer.stat} placeholders, filled from the manifest. */
  /** `only` 'full' = the line is said in the full clip alone (a cut, shorter, drops it); 'cut' = in the cuts
   *  alone (the full clip drops it): a step can say more in the full clip and one line in a 5 s cut. */
  short?: { text: Record<Lang, string>; /** The small line under the title (`clip.caption: 'lake'`). */ sub?: Record<Lang, string>; at?: number; to?: number; only?: 'full' | 'cut' }[];
  /** A small tag over the step's short lines in the clip ("1 · the census"): which measurement this is. */
  eyebrow?: Record<Lang, string>;
  /** A small cartouche in the clip with one mapped feature's own attributes as the data has them (`id` in the
   *  layer `layer`, od:copaci by default), from `from` to `to` seconds into the step; the camera stands on it. */
  featureCard?: { id: string; layer?: string; from: number; to: number; /** false: the posted Video did not show it, and the reading does not either (the default is shown). */ posted?: boolean };
  /** The step's chart in its card (the scroll mode, the slides): `<layer>.<series id>` from the manifest. */
  chart?: string;
  rings?: number[];
  /** An old view of the place shown with this step (place.json `vedute` id): the engraving beside the map. */
  veduta?: string;
  /** Callouts anchored on the map: a label and, optionally, a value ({layer.stat} placeholders allowed); `hand` draws
   *  it as a handwritten note instead of a box (the map as a journal); `n` numbers it, `[n]` in the text is its
   *  button. */
  annotations?: { at: [number, number]; label: Record<Lang, string>; value?: string | Record<Lang, string>; hand?: boolean; n?: number }[];
  /** The move into this step: its easing and its length in seconds. */
  /** The step's subtitle in the clip's .vtt / .srt, short enough to read (at most ~17 characters a second);
   *  without it the subtitle is the full text. */
  sub?: Record<Lang, string>;
  /** What a map at this level of detail is used for, a small secondary line under the step's text
   *  ("Used for: ..."), read with it and in its transcript. */
  use?: Record<Lang, string>;
  /** 2 to 4 big words over the 9:16 clip's map, in its upper third ("{trees.count} TREES"): the numbers only through
   *  {layer.stat} placeholders, never typed (ui/clip-layout.ts bigWordsFit, core/video-timeline.ts dataLane). */
  big?: Record<Lang, string>;
  /** One big number with its unit and its place, top left in every format (ui/hero-figure.ts). */
  figure?: import('./story-card-types').HeroFigure;
  /** The opening card (headline and dek) or the takeaway card (three big figures with labels), centred, faded in and out (ui/kit-cards.ts). */
  photo?: { ids: string[]; seconds?: number };
  /** One small photo card tied to a point on the map by a leader line; its size, point and "what it shows" line from
   * the manifest (ui/clip-overlay/photo-card.ts). */
  photoCard?: import('./story-card-types').PhotoCard;
  kitCard?: import('./story-card-types').KitCard;
  /** A kit card drawn in ink, a place and a year, the year struck through and a later one under it
   * (ui/clip-overlay/bistro.ts). Clip only; the Story says it in the step's long text. */
  historyCard?: import('./story-card-types').HistoryCard;
  /** The flat recipe card of the Story (ui/StoryCartouche.tsx), two periods side by side with their ingredients and
   * sources. Story only, never in the clip (the 3D tray is out). */
  recipeCard?: { title: Record<Lang, string>; columns: { period: Record<Lang, string>; name: Record<Lang, string>; items: Record<Lang, string>[]; source: Record<Lang, string> }[]; note?: Record<Lang, string> };
  /** Notes on the map, a fine line from a place read from the manifest (`{anchor}.border_lng` / `border_lat`) to a short text, on the step's clock (ui/clip-overlay/map-notes.ts). */
  mapNotes?: import('./story-card-types').MapNote[];
  /** The step's chart drawn this tall in its card (a share of the card's width; a tall card for the neighbours' cards). */
  chartShare?: number;
  /** The chart-only card's size in the clip per format (BARE_SCALE otherwise); 9:16 keeps the frame's width. */
  /** The chart card's headline (the takeaway, at most about 50 characters) and its dek (what is measured, units, the limit), over the series' own title; {layer.key} placeholders. */
  /** A 'grouped' chart's bars grow from zero over `seconds`, from `delay` after the chart's own appearance; their values show once whole. */
  chartGrow?: { seconds: number; delay?: number };
  /** From `at` s of the step the UAT whose bar is lit in the chart and whose polygons are lit on the map; the other dims to 35 % over 0.4 s; null = both full (core/uat-focus.ts). */
  uatFocus?: { at: number; uat: 'cluj-napoca' | 'floresti' | null }[];
  /** The unit chart whose dots fly to the map (core/green-dots.ts): the manifest key of the dots; replaces the step's chart card in the clip. */
  unitDots?: import('./green-dots').UnitDotsSpec;
  /** The neighborhoods' circles, from the map into a circle pack and back (core/green-districts.ts); empty object = on. */
  districtPack?: { note?: Record<Lang, string> };
  /** The local petitions' circles, from the map into a circle pack with the ones that have no clear place (core/petition-pack.ts); empty object = on. */
  petitionPack?: Record<string, never>;
  /** The chapter's small label over the cue box, kept for the steps of the chapter (ui/clip-overlay/chapter-kicker.ts). */
  chapter?: Record<Lang, string>;
  /** The chapter's label only between these seconds of the step (the painting's credit while it shows). */
  chapterShow?: [number, number];
  /** Another label in place of the chapter between these seconds of the step (the painting's credit). */
  chapterOver?: { text: Record<Lang, string>; show: [number, number] };
  /** The step's information label under the chapter title ('SOURCE · what it shows'), drawn by the chapter title component */
  info?: Record<Lang, string>;
  /** The camera caps scaled for the flight into this step, like capsScale for its own move */
  flyCaps?: number;
  /** The step's role after its info label: 'place' green, 'noplace' / 'gap' warm (not on the map), the rest neutral */
  role?: { kind: 'place' | 'noplace' | 'context' | 'gap' | 'answer' } & Record<Lang, string>;
  /** The id of the story's `register` source this step is about (its row lit, its marks given); a step without it shows no register. */
  register?: string;
  chartHeadline?: Record<Lang, string>; chartDek?: Record<Lang, string>;
  /** A 'profile' chart drawn over 5 s once landed (with the map's clock), then read whole. */
  chartGrowsWithStep?: boolean;
  chartScale?: { '16x9'?: number; '4x5'?: number; /** The 9:16 card's size over its default (1). */ '9x16'?: number };
  /** A dumbbell's rows coming in one by one in the clip. */
  chartRows?: { at: number; each: number };
  /** A highlight passing over the small multiples' cards in turn, from `at` s, `each` s a card. */
  chartCycle?: { at: number; each: number };
  /** The place's credit keys of the datasets this step's effects draw (the clip's source line names them). */
  credits?: string[];
  /** The big words no earlier than this, seconds into the step (e.g. after the step's line, so the two never
   *  share the top of a 9:16 frame). */
  bigAt?: number;
  /** A row of `of` silhouettes, `lit` of them in the accent, with a short label ("~7 in 10"), from `at` to `to` s into
   * the step (ui/clip-people.ts). */
  people?: import('./story-card-types').PeopleRow;
  /** The map dimmed under a dark glass from `at` to `to` s into the step, so a question stands alone. */
  veil?: import('./story-card-types').Veil;
  /** The step's own key at the right above the lines: a title, a ramp, its ends (ui/clip-key.ts). */
  key?: import('./story-card-types').StepKey;
  /** The walk's clock, counting to the manifest's `minutes` ("route.minutes_round5") with the route ribbon. */
  walkClock?: { minutes: string };
  ease?: StepEase;
  /** With `ease: 'spring'`, how far past the target the first peak goes (share of the move, 0..0.3); refused on a step
   * that states a number. */
  overshoot?: number;
  fly?: number;
  flyMax?: number;
  /** The camera jumps
   *  to this step's view at its first frame, no flight (hidden under a full-frame picture: the step's image). */
  cut?: boolean;
  /** How the clip goes into this step: 'fly' (the default), 'dissolve' (the camera cuts and the old frame
   *  dissolves over the new one, DISSOLVE_S; only between views that do not touch, else a flight) or 'cut' (as `cut`).
   *  core/step-entry.ts. */
  /** With entry 'dissolve', seconds the old frame stays whole before it dissolves (core/step-entry.ts), and the dissolve's length. */
  dissolveHold?: number;
  dissolveS?: number;
  entry?: 'fly' | 'dissolve' | 'cut';
  /** The step's lens: the map's vertical field of view in degrees (0.1-150), or 'wide' (24 mm), 'normal'
   *  (MapLibre's own), 'portrait' (85 mm), 'tele' (200 mm), 'plan' (1 degree); moved over the flight into the step as the
   *  rest of the camera (core/step-fov.ts). Two lenses a day at most. */
  fov?: number | import('./step-fov').Lens;
  /** Seconds into the step when the interior's floors come apart (core/floor-explode.ts), staying apart to its end. */
  floorsApart?: number;
  /** The step's own preset and fx over its theme, how the old look leaves (ui/style-transition.ts), and the
   *  corner label (the style's name, its technique in a few words). */
  preset?: string;
  fx?: Record<string, unknown>;
  transition?: 'cut' | 'wipe' | 'scan' | 'ink' | 'tear';
  label?: { name: Record<Lang, string>; technique: string };
  /** How the step shows as a slide (presentation mode, core/slides.ts): `side` the text beside the map (the
   *  default), `panel` the text alone, `image` a picture alone (with `image`). */
  slide?: 'side' | 'panel' | 'image';
  image?: { src: string; /** The picture's credit key in place.json credits (the clip's source row). */ key?: string; alt: Record<Lang, string>; credit: string; /** The picture kept in the frame's corner over the map (core/image-step.ts IMAGE_INSET). */ inset?: { width?: number; alpha?: number; seconds?: number; margin?: number; side?: 'top-right' | 'left' | 'bottom-right'; hold?: number }; /** Seconds the picture dissolves in (default 0.8). */ fadeIn?: number };
}

export type NamedEase = 'camera' | 'inOut' | 'linear' | 'in' | 'out' | 'cruise';
/** The camera's curves plus the two presets of the motion kit (`settle`: an ease out, no overshoot; `spring`:
 *  critically damped, no overshoot unless the step asks for one and states no number). */
export type Ease = NamedEase | 'settle' | 'spring';
/** A step's own curve, the four numbers of a CSS cubic-bezier(x1, y1, x2, y2); x1 and x2 in 0..1. */
export type Bezier4 = [number, number, number, number];
export type StepEase = Ease | Bezier4;

/** One source of the clip's register: its names, its initials (the tall formats), whether its data are open and whether they are on the map
 *  (true = a filled check, false = an outlined cross, null = no mark), and a note shown in place of the marks (e.g. '0 datasets'). */
export interface RegisterSource { id: string; name: Record<Lang, string>; initials: Record<Lang, string>; open: boolean | null; map: boolean | null; note?: Record<Lang, string> }
/** The register, a small table at the top right that fills in as the clip goes (ui/clip-overlay/source-register.ts): the sources in order of appearance, the two columns' labels (full in 16:9, short in 4:5 and 9:16). */
export interface StoryRegister { columns: { open: { name: Record<Lang, string>; short: Record<Lang, string> }; map: { name: Record<Lang, string>; short: Record<Lang, string> } }; sources: RegisterSource[];
  /** 18:24: the key under the rows, beside the green swatch (on the map) and the warm one (not on the map); no color names. */ key?: { map: Record<Lang, string>; notMap: Record<Lang, string> };
  /** 19:18: the sources whose step keeps the full table throughout (the closing card); the others show it only as they enter, then the compact marks. */ holdFull?: string[] }

export interface Story {
  timelineEvents?: unknown[];
  cartouche?: import('./story-cartouche').StoryCartoucheSpec;
  /** The register of the clip's sources (StoryRegister); the steps name their source with `register`. */
  register?: StoryRegister;
  /** Keyframe tracks over the steps' cameras (core/tracks.ts); a story without them plays as before. */
  tracks?: import('./tracks').StoryTracks;
  /** The thousands separator of the clip's numbers in every language ('.'); the language's own if unset. */
  thousands?: string;
  cutClips?: Partial<Record<'x' | 'linkedin' | 'tiktok' | 'instagram' | 'youtube', { endHold?: number; endingFly?: number; /** 'cut' ends this cut on its last step, no fly-out. */ ending?: 'cut' }>>;
  /** Every word on the clip in sentence case (the cards' labels, the title's eyebrow). */
  sentenceCase?: boolean;
  intro?: string;
  /** The day's film, made outside the map (films/<dir>, built
   *  into apps/viewer/public/films/<dir>), played in place of the map's clip: Play shows it, the export takes its captures. */
  film?: { dir: string };
  /** Where a narrow format crops the film. */
  introAlign?: 'left' | 'center';
  /** The film cut at that second (at the click). */
  introTo?: number;
  flags?: string[];
  id: string;
  day: number;
  posted?: boolean;
  challenge: string;
  /** What the clip shows besides its map, over the rule of core/clip-shows.ts. */
  clip?: { timecode?: boolean; weather?: boolean; landmarks?: boolean;
    /** 'globe' = the clip opens on the end card's globe and its stars, dissolved into the map's globe (core/globe-opening.ts). */ opening?: 'globe';
    /** On the globe steps the star sky behind the map's globe and a thin atmosphere on its limb leave by the zoom (core/descent-fade.ts); true = its own look, or the zoom windows and the strength. */ descent?: boolean | { stars?: [number, number]; atmosphere?: [number, number]; blend?: number };
    /** 'short': the clip says only each step's `short` lines, one at a time (core/short-lines.ts); the long texts
     *  stay in the app. */ text?: 'card' | 'short';
    /** The step that is the clip's climax (0-based, like `cover.step`); its middle falls between 40 and 70 % of the
     * clip and the steps after it are shorter than the steps before. */ climax?: number;
    /** The full cartouche on the end card's final frame (core/final-cartouche.ts). Off unless true: it pushed the end
     * card's lines and the globe up. */ finalCartouche?: boolean;
    /** 'kit' = every chart card at the kit's size (ui/clip-card.ts KIT_CARD): 30 % of the frame's width and 35 % of its height in 16:9, 80 % of the width in 4:5 and 9:16, left in the safe area, its text no smaller than the cue's; the step does not choose. */ chartCard?: 'kit';
    /** 'snowglobe' = the chart cards in the snow globe's style: a glass edge in the stand's colours, the titles in
     * Fraunces 600, the numbers in Inter with tabular figures, the dek in Inter Light
     * (ui/clip-overlay/snowglobe-card.ts). Off unless set. */ cardStyle?: 'snowglobe';
    /** The last short line stays to the clip's end, its own `to` ignored (core/short-lines.ts). */ holdLastLine?: boolean;
    caption?: 'lake';
    /** 'stills': under reduced motion every step is one still frame (its last view), cut to the next;
     *  'dissolve': the same still frames, each dissolving into the next (core/step-entry.ts). */ reducedMotion?: 'stills' | 'dissolve';
    /** The clip's scales (a second of the epochs' run, the relief's exaggeration) in the top-right corner. */ timeScale?: boolean;
    /** The frame's own rules (core/frame-rules.ts, each with its default there). */ sourcePlural?: boolean; sourceClear?: boolean; lineTall?: boolean; lineClear?: boolean; scaleLine?: boolean; northWhen?: 'seen' | 'turned'; /** false: no country outline in the ending's fly-out (it is drawn round a place in it). */ border?: boolean;
    /** 'blur' = the step cards come into focus from a blur (ui/text-focus.ts); 'fade' (the default) the plain cross-fade. */ /** A step's data enters a second after the camera lands (core/data-delay.ts). */ dataDelay?: boolean; textIn?: 'fade' | 'blur';
    /** The end card's source row written out, in each language, in place of the line made from the day's credits
     * (core/clip-credits.ts). */ endSources?: Record<Lang, string>;
    /** The ending's fly-out to the globe in seconds (core/ending.ts ENDING.fly by default). */ endingFly?: number;
    /** With `ending: 'cut'`, a dissolve into the end card, in seconds (core/ending.ts endingFadeOf); 0 = the plain cut.
 */ endingFade?: number;
    /** 'cut' ends on the last step held still, then the end card, no fly-out to the globe; 'none' ends on it with no end card (a story without a day never has one). */ ending?: 'cut' | 'none'; /** The cards drawn over the clip (core/series-cards.ts defaultClipCards else). */ cards?: import('./series-cards').CardKind[];
    /** The theme the ending (fly-out, end card) stands on; the story's theme by default (core/story-ending.ts). */ endingTheme?: string;
    /** The short line's size scaled for this clip. */ lineScale?: number; /** A factor per format on top of it (4:5 and 9:16: the line smaller over the map's hero). */ lineScaleFor?: Partial<Record<'16x9' | '4x5' | '1x1' | '9x16', number>>; /** The frame's bottom margin per format for this clip (core/series-cards.ts setSafeBottom). */ safeBottomFor?: Partial<Record<'16x9' | '4x5' | '1x1' | '9x16', number>>; /** The kit chart card's text boost in 4:5 and 9:16 (0 = none), so its headline holds its size after the card's scale. */ kitTextTop?: number; /** False leaves the petition pack's size legend out (X) */ packSizeLegend?: boolean;
    /** The end card's hold in seconds, in place of core/constellation.ts endSeconds. */ endHold?: number;
    /** Seconds the clip's last line rides the fly-out (0.5 by default, with the step's cards). */ lineOut?: number;
    /** The neighbourhood labels carry the inspected layer's metric in the clip only
     *  when the story asks for it (and says it on screen); off by default in the export, the app unchanged. */ labelMetric?: boolean };
  /** A platform's cut written by hand, instead of the one cutStory makes: the story's steps
   *  `step` in order, each with what changes for the cut (its length, its hold, its lines, its fx merged over). */
  cuts?: Partial<Record<'x' | 'tiktok' | 'linkedin' | 'instagram' | 'youtube' | 'newsroom' | 'pitch', ({ step: number } & Partial<StoryStep>)[]>>;
  /** The language the story opens in when its link names none (`l=`); without it, the browser's. */
  lang?: Lang;
  /** False = the basemap's labels off from the fly-out's first frame (map/fly-out-look.ts). */
  flyOutLabels?: boolean;
  /** The list thumbnail's moment when it is not the cover's (the clip's second, the step whose theme it stands on); the cover stays the first frame. */
  thumb?: { step: number; at: number };
  cover?: { step: number; at?: number | 'climax'; line?: 'hook' | 'title'; /** The cover's own line, in place of the hook or the title. */ text?: Record<Lang, string>;
    dek?: Record<Lang, string>;
    eyebrow?: Record<Lang, string>;
    /** Another moment and line in one language (EN: the 9 / 7 frame), the other keeps the story's. */
    byLang?: Partial<Record<Lang, { step: number; at?: number | 'climax'; text?: Record<Lang, string> }>> };
  /** The day's still images (a reply's, a comment's), made by the pack (scripts/pack-plan.mjs): one frame of `story`
   *  (this one by default) at shot `shot` (1-based), its start or end, in each `fmt`, as ziua-NN-<name>[-<fmt>].png. */
  images?: { story?: string; shot: number; at: 'start' | 'end'; fmt?: ('16x9' | '4x5' | '9x16')[]; name: string; lang?: Lang }[];
  place: string;
  title: Record<Lang, string>;
  objective: Record<Lang, string>;
  unlocked?: Record<Lang, string>;
  theme: string;
  /** The story's own threshold of generalization by scale (core/generalize.ts StoryGeneralize); unset = the theme's. */
  generalize?: { detailMinZoom?: number };
  modules: string[];
  /** 'story' = the map's own clicks off while the story is open, only the story's interactions answer (core/map-clicks.ts). */
  mapClicks?: 'story' | 'all';
  /** Local time of the place for the whole story (sun position), ISO without zone. */
  t?: string;
  /** 'globe' shows the Earth when zoomed out. */
  projection?: 'globe' | 'mercator';
  /** Map effects for this story (boundary-mask ...), on top of the theme's. */
  effects?: string[];
  /** How to read the map, one line per visual channel; doubles as the map's text alternative. */
  howToRead?: Record<Lang, string>[];
  /** What is missing or comes next for this day. */
  next?: Record<Lang, string>;
  /** The series cards, when the defaults (the main layer's count, the objective, its first series) do not fit. */
  card?: {
    number?: { value: string | Record<Lang, string>; label: Record<Lang, string> };
    /** `series` is "<layer>.<series id>" from the manifest. */
    fact?: { text?: Record<Lang, string>; series?: string };
    /** The one line of the first seconds of a clip (E13); the objective otherwise. */
    hook?: Record<Lang, string>;
    /** Finish F3: the story's conclusion on a band at its end, numbers from the manifest, its source under it (the main
     *  layer's, or `layer`'s). */
    conclusion?: { text: Record<Lang, string>; layer?: string };
    /** The end card on the terrain's silhouette over the last seconds of the last step, before the
     *  fly-out to the globe (core/end-silhouette.ts); true = its defaults. Off unless asked. */
    silhouette?: boolean | Partial<import('./end-silhouette').SilhouetteOpts>;
  };
  steps: StoryStep[];
}

/** Every story, by day; filled by fillStories from the content chunk before the first render (loadContent). */
export const stories: Story[] = [];

/** The modules `clip.everyStep` names are on every step of the clip, added once here (so the story, the clip, the export and the tests all see them). */
function withEveryStep(s: Story): Story {
  const every = (s.clip as { everyStep?: string[] } | undefined)?.everyStep;
  if (!every?.length) return s;
  const add = (ms: string[]) => [...new Set([...ms, ...every])];
  return { ...s, modules: add(s.modules ?? []), steps: s.steps.map((st) => (st.clip === false || !st.modules ? st : { ...st, modules: add(st.modules) })) };
}

export function fillStories(files: Record<string, Story>) {
  stories.splice(0, stories.length, ...Object.values(files).map(withEveryStep).sort((a, b) => a.day - b.day));
}

/** The 30-day tour of a place, composed from the first step of each of its stories: ~6 s per day, the day's own
 *  layers and theme, its title and objective as the text. Generated, never written by hand. */
export function tourFor(placeId: string): Story | undefined {
  const own = stories.filter((s) => s.place === placeId && s.day > 0);
  if (!own.length) return undefined;
  const first = own[0];
  return {
    id: `tour-${placeId}`, day: 0, challenge: 'Tour', place: placeId,
    title: { ro: 'Treizeci de zile în trei minute', en: 'Thirty days in three minutes' },
    objective: { ro: 'Toate poveștile locului, pe scurt', en: 'Every story of the place, in short' },
    theme: first.theme, modules: first.modules, projection: first.projection,
    steps: own.map((s) => ({
      cam: s.steps[0].cam, duration: 6, modules: s.modules, theme: s.theme, t: s.steps[0].t ?? s.t, epoch: s.steps[0].epoch,
      title: { ro: `Ziua ${s.day} · ${s.title.ro}`, en: `Day ${s.day} · ${s.title.en}` },
      text: { ro: `Ziua ${s.day}, ${s.challenge}: ${s.title.ro}. ${s.objective.ro}.`, en: `Day ${s.day}, ${s.challenge}: ${s.title.en}. ${s.objective.en}.` },
    })),
  };
}
/** The city in three scales: the Earth at night, Romania, the region around the city (trips, quiet and stars),
 *  the city itself (buildings, the 10-minute pitches) and the commune that grew beside it (the corridor). Written once
 *  for Cluj; every step names its place, so the tour crosses places. */
export function scalesTour(): Story {
  const step = (place: string, cam: [number, number, number, number, number], duration: number, modules: string[], theme: string, ro: string, en: string, title: [string, string], projection: 'globe' | 'mercator' = 'mercator') =>
    ({ place, cam, duration, modules, theme, projection, title: { ro: title[0], en: title[1] }, text: { ro, en } });
  return {
    id: 'scales-cluj', day: 0, challenge: 'Tour', place: 'cluj-napoca',
    title: { ro: 'Clujul pe trei scări', en: 'Cluj in three scales' },
    objective: { ro: 'De la Pământ la strada ta', en: 'From the Earth to your street' },
    theme: 'noapte', modules: [], projection: 'globe',
    steps: [
      step('cluj-napoca', [12, 32, 1.6, 0, 0], 6, [], 'noapte', 'Pământul noaptea: luminile orașelor se văd din spațiu.', 'The Earth at night: the lights of the cities show from space.', ['Pământul', 'The Earth'], 'globe'),
      step('cluj-napoca', [24.9, 45.9, 5.3, 0, 20], 6, [], 'noapte', 'România. În inima Transilvaniei, Clujul.', 'Romania. In the heart of Transylvania, Cluj.', ['România', 'Romania'], 'globe'),
      step('imprejurimi-cluj', [23.59, 46.77, 8.2, -10, 45], 7, ['relief', 'excursii'], 'civic', 'Împrejurimile: unde ajungi într-o excursie de 3, 6 sau 9 ore.', 'The surroundings: where a trip of 3, 6 or 9 hours takes you.', ['Împrejurimile', 'The surroundings']),
      step('imprejurimi-cluj', [23.3, 46.6, 8.4, 20, 50], 6, ['liniste-stele'], 'noapte', 'Departe de drumuri și de lumini: unde e liniște și se văd stelele.', 'Far from roads and lights: where it is quiet and the stars show.', ['Liniște și stele', 'Quiet and stars']),
      step('cluj-napoca', [23.5899, 46.7697, 13.2, -20, 60], 7, ['cladiri-3d'], 'noapte', 'Orașul: zeci de mii de clădiri, fiecare cu înălțimea ei (când o știm).', 'The city: tens of thousands of buildings, each at its height (when we know it).', ['Orașul', 'The city']),
      step('cluj-napoca', [23.58, 46.765, 12.6, 0, 40], 7, ['terenuri'], 'noapte', 'Strada ta: cine are un teren gratuit, un loc de joacă sau un parc la 10 minute de mers.', 'Your street: who has a free pitch, a playground or a park within a 10-minute walk.', ['Strada ta', 'Your street']),
      step('floresti', [23.524, 46.753, 13.2, 0, 55], 7, ['coridor'], 'noapte', 'Și comuna de alături: Floreștiul intră în oraș aproape doar pe DN1.', 'And the commune next door: Floresti enters the city almost only on the DN1.', ['Floreștiul', 'Floresti']),
    ],
  };
}

export function putStory(s: Story): boolean {
  if (!s.id.startsWith('mine-') || !Array.isArray(s.steps) || !s.steps.length) return false;
  const i = stories.findIndex((x) => x.id === s.id);
  if (i >= 0) stories.splice(i, 1, s); else stories.push(s);
  return true;
}

export const storyById = (id?: string) => stories.find((s) => s.id === id) ?? (id === 'scales-cluj' ? scalesTour() : id?.startsWith('tour-') ? tourFor(id.slice(5)) : undefined);

/** The step's name for lists and buttons: its title, else the first words of its text. */
/** A step's text without its own title in front ("The surroundings: where ..." under the title "The surroundings"). */
export function stepBody(step: StoryStep, lang: Lang): string {
  const text = step.text[lang];
  const title = step.title?.[lang];
  if (!title) return text;
  const re = new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:.\\-]\\s*`, 'i');
  const rest = text.replace(re, '');
  return rest === text ? text : rest.charAt(0).toUpperCase() + rest.slice(1);
}

export function stepName(step: StoryStep, lang: Lang): string {
  if (step.title) return step.title[lang];
  const text = step.text[lang].replace(/\{[^}]*\}/g, '').replace(/\s?\[\d\]/g, '').trim();
  const cut = text.length > 42 ? text.slice(0, 42).replace(/\s+\S*$/, '') + '…' : text;
  return cut;
}

/** A story's effects take the theme's away with a "!" ("!traffic", "!lamps": no cars and no
 *  lamps on the roads for that story). The theme as is when the story names none. */
export function withoutEffects<T extends { effects?: unknown[] }>(theme: T, effects?: string[]): T {
  const off = new Set((effects ?? []).filter((e) => e.startsWith('!')).map((e) => e.slice(1)));
  if (!off.size || !theme.effects?.some((e) => off.has(e as string))) return theme;
  return { ...theme, effects: theme.effects.filter((e) => !off.has(e as string)) };
}
