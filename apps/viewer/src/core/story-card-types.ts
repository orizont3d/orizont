// The shapes a story step carries for the overlays of a clip and for the drive and vehicle looks. They live in `core/` so
// that `core/types.ts` and `core/stories.ts` (the story model) depend on nothing outside `core/`: the files that draw
// them (`ui/hero-figure.ts`, `ui/kit-cards.ts`, `ui/clip-overlay/map-notes.ts`, `ui/clip-people.ts`, `ui/clip-key.ts`,
// `core/drive.ts`, `core/drive-challenge.ts`, `core/series-cards.ts`, `three/vehicle-layer.ts`) re-export them, so every
// existing import keeps working. Types only: no runtime code here (`core/story-boundary.test.ts` keeps it that way).
import type { Lang } from './types';

export interface HeroFigure { value: string; unit: Record<Lang, string>; label: Record<Lang, string>; at?: number; to?: number; /** 'tr': top right (a step whose chart card takes the top left); 'c': the frame's centre, over a veil; 'tl' by default. */ corner?: 'tl' | 'tr' | 'c' }

export interface KitCard { /** 'open': a headline and its dek; 'takeaway': up to three big figures with labels. */ kind: 'open' | 'takeaway'; headline?: Record<Lang, string>; dek?: Record<Lang, string>; items?: { value: string; label: Record<Lang, string> }[]; at?: number; to?: number }

export interface MapNote { at: number; to: number; anchor: string; /** the manifest's place the note points to: `{anchor}.{pin}_lng` / `_lat` (default `border`) */ pin?: string; text: Record<Lang, string>; /** the side the text stands on (default: the side with more room) and how high above the place, in text sizes (default 3); the pin goes up vertically, then horizontally to the text */ side?: 'left' | 'right'; rise?: number; /** the note's line and text in the theme's warm accent (the frame's one warm element) */ warm?: boolean }

export interface PeopleRow { lit: number; of: number; at: number; to: number; label: Record<Lang, string> }
export interface Veil { at: number; to: number; alpha?: number }

/** The symbols a key draws (ui/clip-key.ts drawSwatch): its own marks, the access marks (ui/access-swatch.ts) and the
 *  hex board's (ui/hex-board-swatch.ts); clip-key.ts checks at compile time that the two lists stay inside this one. */
export type KeyShape = 'dot' | 'rings' | 'line' | 'dashed' | 'hatch' | 'tone' | 'wedge' | 'circle' | 'ring'
  | 'half' | 'square' | 'hollow' | 'tick' | 'sound'
  | 'hex' | 'hex-hatch' | 'prism' | 'tree' | 'house'
  | 'hex-dirt2' | 'hex-sand' | 'hex-grass' | 'hex-dirt' | 'hex-stone' | 'hex-water' | 'hex-outline';
export interface StepKey {
  title: Record<Lang, string>; colors?: string[]; low?: Record<Lang, string>; high?: Record<Lang, string>;
  note?: Record<Lang, string>;
  /** The categorical key's type size against the usual 22 px at 1080 (never under the frame's text floor,
   *  MIN_TEXT), and its corner. */
  scale?: number; corner?: 'top-left' | 'top-right';
  /** The corner per format ('16x9', '4x5', '9x16'); a format left out takes `corner`, null = the template's place */
  cornerFor?: Record<string, 'top-left' | 'top-right' | null>;
  /** A shorter note per format ('4x5', '9x16'); a format left out takes `note` */
  noteFor?: Record<string, Record<Lang, string>>;
  /** Seconds into the step before the key shows (the camera's arrival on a continuous tour). */
  at?: number;
  /** The seconds a row's bar takes to grow, from its own `growAt`. */
  barSeconds?: number;
  items?: { /** A bar under the row, as long as this value against the key's largest, with the figure: a manifest key, e.g. "{flood-anar.f10_buildings}" */ value?: string; /** seconds into the step the bar starts growing (absent: at once) */ growAt?: number; color: string; /** The ring of the bead / bar in the bistro legends (a darker shade of the color); absent = the ink. */ ring?: string; label: Record<Lang, string>; /** The swatch's second color (drawSwatch `ground`). */ ground?: string; /** How the symbol is drawn on the map. Absent = the square. */ shape?: KeyShape; /** An area the story draws itself: the rounded square (outlined in `ground`). `shape: 'square'` is the access symbol, not an area. */ kind?: 'fill' }[];
}

export interface Gate { name: string; at: [number, number] }
export interface Challenge { from: Gate; to: Gate }

export interface ChaseParams { height: number; pitch: number; ahead: number; below: number }

export interface VehicleLook { body: string; glass: string; warm: string; tail: string; beamLength: number; beamWidth: number; beamOpacity: number; trailSeconds: number; contrailWidth: number; contrailOpacity: number; tailTrailWidth: number; tailTrailOpacity: number; /** A compass rose on the ground under the car (N12), north fixed, and its diameter in m. */ compass: boolean; compassSize: number; compassOpacity: number;
  /** A pool of light under the car: its strength (0 = none), diameter in m and colour ('' = the warm light). */ halo: number; haloSize: number; haloColor: string;
  /** The bicycle's rider (2B): the theme's accent ('' = the warm light). */ accent: string;
  /** F23: the local car's shape. */ car?: 'generic' | 'dacia-1300' | 'taxi-ny' }

export type CardKind = 'title' | 'number' | 'compare' | 'fact' | 'panel' | 'cartouche' | 'clock' | 'hook' | 'credit' | 'stamp' | 'conclusion' | 'legend';

export interface MiniMap { ride: string; trails?: string; trailsArea?: string; bbox: [number, number, number, number] }
export interface StepProfile { src: string; trail: string; /** The focus sweeps the whole profile over the step (a cross-section, no walker). */ sweep?: boolean;
  /** The section line on the map (its point moves with the chart's focus) and the letters of its ends. */ line?: [number, number][]; ends?: [string, string]; /** A still chart, no focus line or marker. */ still?: boolean; /** 15:37: the chart's title (the trail's OSM name, shortened). */ title?: Record<string, string>; /** 16:47: the trail in the subject's cyan, the same as on the map. */ color?: string }
export interface PhotoCard {
  /** The photo's id in the manifest entry `key` (stats.photos[].id). */
  id: string;
  /** The copy's file, relative to the data folder (`data/<place>/photos/<day>/<id>.jpg`): what the clip decodes. */
  src: string;
  /** The manifest entry of the photos (default `photos-23`). */
  key?: string;
  /** Seconds into the step the card comes in and goes out (default 0.6 to the step's end less 0.4). */
  at?: number; to?: number;
  /** The card stands in the Story only (ui/StoryCartouche.tsx); the clip draws and decodes nothing of it. */
  storyOnly?: boolean;
  /** The corner the card stands in (default left). */
  side?: 'left' | 'right';
  /** A short bold line over the "what it shows" line, e.g. "You are here". */
  title?: Record<Lang, string>;
}
export interface HistoryRow { year: string; name: string; label: Record<Lang, string>; items: Record<Lang, string[]>; at?: number }
export interface HistoryCard { rows: HistoryRow[]; fadeIn?: boolean; fadeOut?: boolean }
