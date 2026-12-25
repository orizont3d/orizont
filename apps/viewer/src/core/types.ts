// Shapes of the config files (see ../../schemas and docs/ARCHITECTURE.md).
export type { Lang } from '@orizont3d/core/lang';
import type { Lang } from '@orizont3d/core/lang';
/** An old view of the place (place.json `vedute`): the image, its credit, the camera that sees the city from its angle
 *  (lng, lat, zoom, bearing, pitch) and the landmarks: where on the image (0..1, x right, y down) and on the map. */
export interface Veduta {
  id: string; title: Record<Lang, string>; year: string; author?: string; commons: string; credit: string; url: string;
  cam: [number, number, number, number, number]; camNote?: Record<Lang, string>;
  landmarks: { id: string; name: Record<Lang, string>; img: [number, number]; lng: number; lat: number; sure: boolean }[];
}
/** The sky from the ground: the spot, the moment, its sky glow, the constellations drawn and the slow turn. */
/** An old photo of the place: the file, its credit and licence, and the ground points matched between the photo and
 *  the map that put the camera where the photographer stood. */
export interface OldPhoto {
  id: string; title: Record<Lang, string>; year: string; url: string; width: number; height: number;
  credit: string; license: string; source: string;
  points: { px: [number, number]; lnglat: [number, number]; h?: number }[];
  /** The photographer's eye above the ground (m): 1.6 standing, more from a window or a balcony. */
  eye?: number;
}

/** A 360 view taken at a point: a still equirectangular photo or a 360 film, with its credit and licence; a pin on
 *  the map opens it. */
export interface Sphere360Point {
  id: string; title: Record<Lang, string>; lnglat: [number, number]; url: string; kind: 'photo' | 'video';
  credit: string; license: string; date?: string;
  /** A labelled test image until the real capture; shown as such, removed before launch. */
  placeholder?: boolean;
}

export interface GroundSky { lng: number; lat: number; when: Date; glow: number | null; figures: boolean; spin: boolean; /** The names on the sky (when fx.skyLabels is on); undefined = shown. */ labels?: boolean }
export type PlaceType = 'oras' | 'comuna' | 'zona' | 'tara';

/** `tier`: A open, B non-commercial, C proprietary API under its terms, D licence not confirmed. */
export interface Credit { text: string; /** The on-screen form (the clip's source line, the end card): one for both languages, or {ro, en}; `text` stays the full credit (the app's Source panel, the CSV, the first comment). */ short?: string | Record<Lang, string>; license: string; url?: string; tier?: 'A' | 'B' | 'C' | 'D'; /** The provider this dataset comes from (a key of the place's `creditProviders`) and its name inside that provider's merged line (core/end-silhouette.ts mergedCreditLines). */ provider?: string; part?: string | Record<Lang, string>; /** The bare name for a short on-frame credit (cutClips.x.creditShort) */ name?: string; /** The least on-frame form its licence asks for, checked at the source; used in the clip's source row only where the line does not fit, and only where the story sets `clip.creditCompact` (ui/clip-layout.ts fitSourceLine) */ compact?: string | Record<Lang, string> }

/** What the map draws for a layer the place has no data for: the global set's step, name, licence, level and exact
 *  citation (data/_global/manifest.json). */
export interface SourceCascade { treapta: 'global' | 'modeled'; name: string; license: string; tier: 'A' | 'B' | 'C' | 'D'; citation: string; layer: string; reduced?: boolean; sourceM?: number | null; shownM?: number | null }
export interface Place {
  /** One line per provider on the end card on the silhouette: the line in each language, {parts} the datasets' `part`s. */
  creditProviders?: Record<string, Record<Lang, string>>;
  id: string;
  /** F23: the local car of the drive (generic by default). */
  car?: 'generic' | 'dacia-1300' | 'taxi-ny';
  type: PlaceType;
  name: Record<Lang, string>;
  codes?: { siruta?: string; fips?: string };
  country: string;
  /** The place's region for the place list (NUTS-2 `RO11` or ISO 3166-2 `US-NY`), from data (scripts/place-regions.mjs). */
  adminRegion?: string;
  center: [number, number];
  bbox: [number, number, number, number];
  boundary?: string;
  camera: { zoom: number; pitch: number; bearing: number };
  timezone: string;
  subunits: { id: string; type: string; name: string }[];
  /** A terrain (`raster-dem`) may name its tile size and deepest zoom: Mapterhorn's fine LiDAR tiles are 512 px to z16. */
  /** Shown on the start globe and in the panel's list (missing = true); false until its day comes (core/home-places.ts). */
  visible?: boolean;
  sources: Record<string, { kind: string; url: string; credit?: string; private?: boolean; /** Shown only with `?f=<flag>` (core/flagged-modules.ts). */ flag?: string; title?: Record<Lang, string>; /** The canopy layer's named forests, for the trees' legend (Cluj: Hoia, Faget). */ forests?: Record<Lang, string>; year?: string; tileSize?: 256 | 512; maxzoom?: number; /** A series of the layer's manifest counted from another source (`mapped_by_year`: ohsome), by its credit key. */ seriesCredit?: Record<string, string>; /** The licence is not confirmed for publishing yet (the MTA timetable): the story steps that need it play their fallback (core/licence-gate.ts). */ unconfirmed?: boolean; /** Kind `raster-clip`: the WMS layer (then `url` is the WMS base), the coverage polygon's GeoJSON (a data path), the no-data white keyed out, the source's minzoom and the cross-fade over one zoom level from it. */ wms?: string; coverage?: string; keyWhite?: boolean; minzoom?: number; fadeIn?: boolean; /** One georeferenced picture, its four corners (lng, lat: top left, top right, bottom right, bottom left). */ coordinates?: [[number, number], [number, number], [number, number], [number, number]]; /** Set only on the map's copy of a place (core/layer-cascade/global-sources.ts), never in place.json: this source is the global set of the cascade, its step and source said on the layer, the legend, the sheet and the cartouche. */ cascade?: SourceCascade }>;
  /** The place's airport, for the fly mode's landing. */
  airfield?: { name: string; ref?: string; runway: [[number, number], [number, number]] };
  /** Gaussian splat captures of monuments. */
  splats?: import('./splats').SplatEntry[];
  viewpoints?: { id: string; name: Record<Lang, string>; lon: number; lat: number; height: number }[];
  /** Old city views: a public-domain engraving, the camera at its angle, the landmarks found in both. */
  vedute?: Veduta[];
  photos?: OldPhoto[];
  spheres?: Sphere360Point[];
  /** A walking tour along a named line: its stops come from the walk step (sources.walk). */
  walk?: { along: string; title: Record<Lang, string>; radius?: number };
  /** One real light for the evening-in-fog look: where, its name and colour, whether it stands on water, and the
   *  record it comes from. */
  beacon?: import('./beacon').Beacon;
  /** Buildings really floodlit at night, each with the public source that says so. */
  floodlit?: { name: string; at: [number, number]; source: string }[];
  /** The driving challenge: start and finish at two real places. */
  challenge?: import('./drive-challenge').Challenge;
  modules: string[];
  /** The events of the place (places/<id>/hazards/<event>.json), read by the pipeline and the module hazarde. */
  hazards?: { events: string[] };
  defaultTheme: string;
  credits: Record<string, Credit>;
}

export interface SkyPalette { sky: string; horizon: string; fog: string }

export interface Theme {
  id: string;
  extends: string | null;
  mode: 'light' | 'dark';
  name: Record<Lang, string>;
  /** What the theme is and what in it is decorative, a sentence or two per language (optional). */
  description?: Record<Lang, string>;
  /** The family in the header's theme dropdown (oras, propuse, graphic). */
  group?: string;
  /** Where the style comes from. */
  credit?: ThemeCredit;
  palette: { bg: string; ink: string; accent: string; ramp: string[] };
  /** display: the titles' face (panel titles, the clip's title and hook, the cartouche's title); empty = ui. */
  fonts?: { ui?: string; mono?: string; display?: string; labels?: string[] };
  /** The panels' corners (px), the blur behind them (px) and their shadow (CSS); missing = today's panels. */
  panel?: { radius?: number; blur?: number; shadow?: string };
  /** Semantic UI tokens, applied as CSS variables --<name>. */
  ui?: Record<string, string>;
  basemap: {
    style: string;
    /** `layout`, `filter`, `minzoom` / `maxzoom`: a rule may also hide layers, narrow them (the
     *  few labels a story needs) and set the zooms they show at; the style's own values come back with another theme. */
    overrides?: { match: string; paint: Record<string, unknown>; layout?: Record<string, unknown>; filter?: unknown; minzoom?: number; maxzoom?: number }[];
    /** Hillshade from the place's terrain source under the roads (the civic "document" look). `shadow`, `highlight`,
     *  `accent` (CSS colors): the theme's own in place of the warm paper defaults (its strength: fx.hillshade). */
    hillshade?: { opacity?: number; shadow?: string; highlight?: string; accent?: string } | null;
    /** NASA Black Marble 2016 night lights (GIBS, the start globe's own source) as the ground
     *  of the map, over the background and under the water, dimmed: `opacity` x `brightnessMax` is the brightest the
     *  ground gets (a share of white), kept low enough for the data marks to hold 3:1 over a city's core. */
    nightLights?: { opacity?: number; brightnessMax?: number; contrast?: number; saturation?: number } | null;
  };
  /** The hazards module's 10 km squares off (`cells: false`): a story's theme, where the felt
   *  reports are drawn by the story's own looks and the squares are only the static map's fallback. */
  hazards?: { cells?: boolean };
  /** Sky, horizon and fog colours at night, at golden hour and by day; mixed by the sun's altitude. */
  sky?: { night: SkyPalette; golden: SkyPalette; day: SkyPalette; 'atmosphere-blend'?: number };
  light?: Record<string, unknown>;
  /** The street as a surface at street level: asphalt, footway, kerb, markings, grain; defaults from the palette. */
  street?: Partial<import('./street').StreetLook>;
  /** The city's lights (windows, car lights, lamps): `floor` 0-1 is how lit they are at least, whatever the hour. */
  lights?: { floor?: number };
  /** Look parameters of the effects (tuned in the `?tune=1` panel; core/fx.ts lists them with their ranges). */
  fx?: import('./fx').FxTokens & {
    chase?: { car?: Partial<import('./drive').ChaseParams>; plane?: Partial<import('./drive').ChaseParams> };
    vehicle?: Partial<import('./story-card-types').VehicleLook>;
  };
  layers?: Record<string, unknown>;
  /** The base map's colors per season (core/season-paint.ts), eased on the clip's clock by fx.weatherDance.season. */
  seasons?: import('./season-paint').SeasonPalettes;
  effects?: unknown[];
  a11y?: { minContrast?: number; reducedMotion?: { disable: string[] }; highContrastVariant?: string };
}

/** Camera as kept in the URL: lng, lat, zoom, bearing, pitch. */
export interface Camera { lng: number; lat: number; zoom: number; bearing: number; pitch: number }
/** The view the start globe hands to the map (core/handoff.ts): with the padding that puts its centre where the start
 *  globe's stands. */
export type HandoffCamera = Camera & { padding?: { left: number; right: number; top: number; bottom: number } };

export interface AppState {
  place: string;
  theme: string;
  modules: string[];
  cam?: Camera;
  t?: string;
  sel?: string;
  /** `go=`: a neighborhood, landmark or street name to fly to once (the launch's "Try it" link, core/try-link.ts). */
  go?: string;
  /** A question asked, or a street / name searched, when the app opens (`q=`, core/search-link.ts). */
  q?: string;
  story?: string;
  projection?: 'globe' | 'mercator';
  /** UI language; absent = the browser's. */
  lang?: Lang;
  view: 'map' | 'list';
  /** Photo mode: only the map, the scale and the badge (captures, thumbnails). */
  photo?: boolean;
  /** Plan mode: from straight above, near-orthographic, north up, the numeric scale in the cartouche. */
  plan?: boolean;
  /** The walking tour's panel open: the link a QR code carries to a phone. */
  walk?: boolean;
  /** The screen instruments shown, once changed from their defaults (element 14, core/screen-widgets.ts). */
  ui?: import('./screen-widgets').Widget[];
  /** `ui=full`: the full interface stays on while a tour plays (by default Play shows only what the clip will). */
  uiFull?: boolean;
  /** Sub-view per module (module id -> variant id). */
  variant?: Record<string, string>;
  /** Epoch shown (layers with `epochs` are cut at this year); absent = everything. */
  epoch?: number;
  /** Two epochs side by side (N14): the left half shows the first, the right half the second. */
  split?: [number, number];
  /** `loc=<lat>,<lon>`: a point with no place of its own, opened in place. */
  loc?: { lat: number; lon: number };
  /** The start screen: the globe with the curated places (no place in the link). */
  home?: boolean;
  /** The start screen with only the globe and the ring (the panel, the bar and the weather folded; `only=map`). */
  bare?: boolean;
  /** The global view (live layers) on the start globe, `global=1`; absent = off, nothing read. */
  global?: boolean;
  /** The story step's view and the growth out of a flat one (core/view-mode.ts); not in the link. */
  scene?: import('./view-mode').Scene;
  /** Scroll mode: the story opens on the Play page, paused, to be read by scrolling. */
  mode?: 'scroll' | 'slides';
  /** The story step shown on the Play page (0-based). */
  step?: number;
  /** The time machine on the globe: a UTC minute 'YYYY-MM-DDTHH:MM'; absent = now, live. */
  when?: string;
  /** The series cards over the map, in order, and the post format whose frame they sit in. */
  cards?: import('./series-cards').CardKind[];
  format?: '16x9' | '4x5' | '1x1' | '9x16';
}

/** A gallery theme's credit: A = an open style taken as it is (its license, the attribution it requires); B = our own
 *  theme with the same cartographic intent, nothing copied. */
export interface ThemeCredit {
  verdict: 'A' | 'B';
  attribution: string;
  source?: { name: string; publisher: string; url: string };
  styleLicense?: string;
  licenseUrl?: string;
  fonts?: { family: string; license: string }[];
  sprite?: { own: boolean; source?: string; license?: string };
  intent?: string;
  references?: { name: string; publisher: string }[];
  copied?: string;
  /** The gallery's "About this style" text (what it is for, its origin, what we changed, license and credit). */
  about?: { en: string; ro: string };
  /** Credits the license asks for on the map that the tiles do not carry (CARTO on Voyager). */
  onMap?: { text: string; url: string }[];
}
