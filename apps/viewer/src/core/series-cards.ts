// A title card (day, challenge, title), the big number, the comparison with the same day in the other city, and a
// fact card (a short text, a small chart of a real series, the source). The numbers come from the manifests, never
// typed by hand; a number that cannot be read leaves its card out (null over wrong). Three formats from the same
// scene: 16:9, 4:5 (more of a phone screen in the feed) and 1:1, each with a safe zone the cards stay inside. The
// types and the small readers live here (the app's entry reads the URL with them); the cards are built in
// series-cards-build.ts, loaded with the export.
import type { Manifest, Series } from '@orizont3d/data/manifest';
import type { Story, StoryStep } from './stories';
import type { Lang, Place } from './types';

export type Format = '16x9' | '4x5' | '1x1' | '9x16';
import type { CardKind } from './story-card-types';
export type { CardKind };
export const CARD_KINDS: CardKind[] = ['title', 'number', 'compare', 'fact', 'panel', 'cartouche', 'clock', 'hook', 'credit', 'stamp', 'conclusion', 'legend'];
const RATIO: Record<Format, number> = { '16x9': 16 / 9, '4x5': 4 / 5, '1x1': 1, '9x16': 9 / 16 };

export function parseFormat(s: string | null | undefined): Format | null {
  return s === '16x9' || s === '4x5' || s === '1x1' || s === '9x16' ? s : null;
}

/** The cards a clip carries when nobody chose: the export dialog's default, and what Play shows (the layer legend on
 *  Manhattan's clips). */
export const defaultClipCards = (story: Pick<Story, 'place'>): CardKind[] => ['title', 'number', 'compare', 'stamp', 'conclusion', ...(story.place === 'manhattan' ? ['legend' as const] : [])];

export function parseCards(s: string | null | undefined): CardKind[] {
  if (s === 'all') return [...CARD_KINDS];
  const out: CardKind[] = [];
  for (const k of (s ?? '').split(',')) if ((CARD_KINDS as string[]).includes(k) && !out.includes(k as CardKind)) out.push(k as CardKind);
  return out;
}

/** The largest rectangle of the format, centred in a view of w x h pixels. */
export function frameRect(w: number, h: number, format: Format) {
  const r = RATIO[format];
  const fw = Math.min(w, h * r), fh = fw / r;
  return { x: Math.round((w - fw) / 2), y: Math.round((h - fh) / 2), w: Math.round(fw), h: Math.round(fh) };
}

/** Margins (fractions of the frame) the cards and subtitles keep: the platforms crop the edges and lay their buttons
 *  over the bottom of a 4:5 post. `captions`: the platform lays its own captions over the clip's foot (the clean YouTube
 *  variant, `caption=none`), so the 16:9 keeps its bottom 20% free. */
/** A clip may set its own
 *  bottom margin per format (`clip.safeBottomFor`, e.g. { '4x5': 0.06 }: a feed post has no buttons over its foot);
 *  set by the clip's frame for the clip being drawn, cleared (nothing given) for every other story. */
let ownBottom: Partial<Record<Format, number>> | undefined;
export function setSafeBottom(per: Partial<Record<Format, number>> | undefined) { ownBottom = per; }
export function safeInsets(format: Format, captions = false) {
  const base = baseInsets(format, captions), own = ownBottom?.[format];
  return own !== undefined && own >= 0.02 && own <= 0.4 ? { ...base, bottom: own } : base;
}
function baseInsets(format: Format, captions = false) {
  // 9:16 (TikTok, Reels, Shorts): the platform lays its caption and buttons over the bottom 25% and the right 14%.
  if (format === '9x16') return { top: 0.08, right: 0.14, bottom: 0.25, left: 0.06 };
  if (format === '4x5') return { top: 0.06, right: 0.06, bottom: 0.14, left: 0.06 };
  if (format === '1x1') return { top: 0.06, right: 0.06, bottom: 0.08, left: 0.06 };
  return { top: 0.05, right: 0.04, bottom: captions ? 0.2 : 0.07, left: 0.04 };
}

/** One ring of a legend swatch, read from a layer's live paint (its colour and opacity), widest first. */
export interface LegendRing { color: string; opacity: number }

export interface CardContext {
  lang: Lang;
  /** Who draws the map (the cartouche's "drawn by"); empty = the row is left out. */
  drawnBy?: string;
  /** The manifest layer behind a module (its first required source). */
  layerOf: (moduleId: string) => string | undefined;
  moduleTitle: (moduleId: string) => Record<Lang, string> | undefined;
  placeName: (placeId: string) => string;
  manifests: Record<string, Manifest | null | undefined>;
  stories: Story[];
  /** The sky is the real one (fx.clouds.source 'real'): its source joins the credits and the cartouche. */
  realClouds?: boolean;
  /** The effects' own data (core/fx-sources.ts): their manifest entries join the credits and the cartouche. */
  fxSources?: { key: string; label: Record<Lang, string> }[];
  /** A layer's data tier A-D: shown with its licence in the band and the cartouche. */
  tierOf?: (placeId: string, layerKey: string) => string | undefined;
  /** A module's legend in the story's theme (the swatches and their labels, units included). */
  legendOf?: (moduleId: string) => { label: Record<Lang, string>; color: string; kind?: string; rings?: LegendRing[] }[] | undefined;
  /** A layer's short line for the cartouche (what it does not show of people). */
  noteOf?: (moduleId: string) => Record<Lang, string> | undefined;
  /** With both, the source line follows the frame (core/frame-credits.ts): every dataset the step shows. */
  placeOf?: (placeId: string) => Place | undefined;
  creditsOf?: (moduleId: string, place: Place) => string[];
}

export interface Cards {
  title: { day: number; challenge: string; title: string; place: string };
  number: { value: string; label: string } | null;
  compare: { label: string; a: { place: string; value: string; source?: string }; b: { place: string; value: string; source?: string } } | null;
  fact: { text: string; series: Series | null } | null;
  source: string | null;
  /** The source line of a step (the clip's frames): every dataset the step shows, from the place's credits. */
  sourceFor?: (step: StoryStep) => string | null;
  /** The tune panel left in the frame (N13): the clip's levers as a small mono panel, the hour as a slider the clock drags. */
  panel: { theme: string; layers: string[]; place: string } | null;
  /** Every layer of the story with its source and licence (M7): the credit band and the cartouche read them. */
  sources: { layer: string; source: string; license: string; extracted: string; tier?: string }[];
  /** The technical-drawing title block (M7, E17): the fixed fields; scale, north and the clock come from the frame. */
  /** The main layer's legend in the frame: its title and up to seven swatches. */
  legend: { title: string; items: { label: string; color: string; kind?: string; rings?: LegendRing[] }[] } | null;
  cartouche: { title: string; place: string; projection: string; drawnBy: string; /** The place's card, each value with its source; a missing one is left out. */ facts: { area?: string; population?: string; elevation?: string }; /** The layers' short lines on people, each once. */ notes?: string[] };
  /** The hook of the first seconds (E13): the story's own, else its objective. */
  hook: string;
  /** Finish F3: the date, hour and place of the story's clock, stamped like an index card ("13 NOIEMBRIE 2026 · 22:00 / CLUJ-NAPOCA"). */
  stamp: string | null;
  /** Finish F3: the conclusion on a band, its source under it; null without one or with an unread number. */
  conclusion: { text: string; source: string } | null;
}
