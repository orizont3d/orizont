// The checks and tools of the dev server. Both effects fold away in a build (`import.meta.env.DEV` is false there).
import { useEffect } from 'react';
import { privateModule } from '../core/private-slots';
import type { OdModule } from '../core/module';
import type { Place } from '../core/types';
import type { Map as MLMap } from 'maplibre-gl';

/** A missing data file of the place is said out loud in dev, never a silent empty layer. */
export function useDevDataCheck(place: Place, active: OdModule[]) {
  // In dev, a missing data file of the place is a red band and a console.error, never a silent empty layer only the
  // sources the view uses now (the active modules'); never on a render page or while exporting
  const neededSources = active.flatMap((m) => m.requires ?? []).sort().join(',');
  useEffect(() => { if (import.meta.env.DEV) void Promise.all([import('../core/dev-data-check'), import('../core/anim-clock')]).then(([m, c]) => m.checkPlaceSources(place, neededSources ? neededSources.split(',') : [], location.search, c.exporting())); }, [place.id, neededSources]);
}

/** The Theatre editor over the map (?edit=1[&story=<id>]). */
export function useTheatreDev(mapInst: MLMap | null) {
  // The Theatre editor over the map, on the dev server only (?edit=1[&story=<id>]); the whole branch folds away in a
  // build.
  useEffect(() => {
    if (!import.meta.env.DEV || !mapInst) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('edit') !== '1') return;
    let stop: (() => void) | undefined, gone = false;
    // Through the private slot; in the public repository the slot is empty and?edit=1 does nothing.
    void privateModule('theatreDev').then((m) => m?.startTheatre(mapInst, q.get('story') ?? '07-in-jurul-clujului')).then((s) => { if (!s) return; if (gone) s(); else stop = s; });
    return () => { gone = true; stop?.(); };
  }, [mapInst]);
}
