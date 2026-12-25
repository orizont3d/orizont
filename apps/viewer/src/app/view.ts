import type { FxValues } from '../core/fx';
import type { Story } from '../core/stories';
import type { AppState, Camera, HandoffCamera, Lang, Place, Theme } from '../core/types';
import type { PlayState } from '../ui/PlayStory';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Map as MLMap } from 'maplibre-gl';

/** A patch of the state kept in the link. */
export type Update = (patch: Partial<AppState>) => void;
/** A camera request for the map: fly to `cam` (the place's default view when left out). */
export type GoTo = (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void;

/** What every render piece of the app reads: the state kept in the link and what the root derives from it. */
export interface AppView {
  state: AppState;
  update: Update;
  goTo: GoTo;
  lang: Lang;
  place: Place;
  /** The theme as shown and its look values (app/use-shown-theme.ts). */
  theme: Theme;
  looks: FxValues;
  /** The map, once it is made. */
  mapInst: MLMap | null;
  /** The place's manifest with the figures the open story reads. */
  manifest: Manifest | null;
  reducedMotion: boolean;
  /** The open story and where its tour stands; `play` is null in Explore. */
  story: Story | undefined;
  play: PlayState | null;
}
