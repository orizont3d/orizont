// What the viewer hands the adopted tools' host, written where the viewer can read it. Type-only: nothing here runs.
import type { Map as MLMap } from 'maplibre-gl';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Place } from '../core/types';
import type { Story, StoryStep } from '../core/stories';

export type AdoptLang = 'en' | 'ro';

/** What the app hands the host: its live theme and modules, and its own state update. */
export interface AdoptAppBridge {
  theme: string;
  modules: readonly string[];
  apply(patch: { theme?: string; modules?: string[] }): void;
  /** The app's tuning layer (the Tune panel's state, `look=` in the link): a value set at a path of the theme as shown,
   *  undefined puts the theme's own back. The style editor previews the palette through it. */
  tune?(path: string, value: unknown): void;
  /** Plays a story with the app's own Play. "My story" plays the story the person wrote; absent outside the app. */
  play?(story: Story): void;
  applyStep?(story: Story, step: StoryStep): Promise<void>;
  endSteps?(): void;
  clipLooks?(): AdoptClipLooks;
}

/** The app's clip looks as the export reads them (App.tsx `looks`), for the short. */
export interface AdoptClipLooks {
  tiltShift?: import('../core/tilt-shift').TiltShiftLook;
  grade?: import('../core/grade').GradeLook;
  duotone?: import('../core/duotone').DuotoneLook;
  cardsLook?: import('../ui/draw-cards').CardsLook;
  hud?: import('../ui/clip-overlay/record-cards').ClipFrame['hud'];
  revealLook?: import('../core/reveal').RevealLook;
  nightVeil?: import('../core/night-veil').NightVeilLook;
  showTimecode: boolean;
  /** The drawn paper and the torn paper are on: not drawn in a short yet (said in its panel). */
  drawn: boolean;
  tear: boolean;
}

/** An active module as the host reads it. */
export interface ModuleLike { id: string; title: Record<AdoptLang, string>; requires: string[] }
/** The place as the host reads it. */
export type PlaceLike = Pick<Place, 'id' | 'sources' | 'credits'>;

/** The host's props (AdoptHost.tsx passes them through, with the flags of the link as `enabled`). */
export interface HostProps {
  enabled: string[];
  map: MLMap | null;
  lang: AdoptLang;
  place: PlaceLike;
  /** The active modules (their data layers are what the filter and the export read). */
  modules: readonly ModuleLike[];
  manifest: Manifest | null;
  /** The app's live theme and modules and its state update, for the sample gallery's port. */
  app?: AdoptAppBridge;
}

/** A line of the tools' registry: the flag and a loader of the tool's descriptor (its shape is the host's business). */
export interface ToolEntry {
  flag: string;
  descriptor: () => Promise<{ default: unknown }>;
}
