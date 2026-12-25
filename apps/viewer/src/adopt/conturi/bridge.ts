// The two shapes the account UI needs from its host, written here so the account code names no private folder
// (scripts/free-boundary.test.ts). They are the account's slice of the adoption host's AdoptAppBridge and AdoptContext
// types: those still fit here structurally, so the parked descriptor loads host.tsx unchanged.
import type { Map as MLMap } from 'maplibre-gl';

/** What the account reads and sets of the app: the theme and the modules of a saved project. */
export interface AccountAppBridge {
  theme: string;
  modules: readonly string[];
  apply(patch: { theme?: string; modules?: string[] }): void;
}

/** The props the account host is mounted with. */
export interface AccountHostProps {
  map: MLMap | null;
  lang: 'en' | 'ro';
  place: string;
  app?: AccountAppBridge;
  onClose: () => void;
}
