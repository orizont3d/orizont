import { useCallback, useEffect, useRef, useState } from 'react';
import { labelLines } from '../core/diorama-view';
import type { AppState, Theme } from '../core/types';
import type { FxValues } from '../core/fx';
import type { Lang, Place } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';


/** The 3D diorama: of a natural place, or of the view (its square, its buildings, the label on the plinth), with the
 *  floating island's caption. */
export function useDiorama({ state, place, theme, looks, lang, manifest }: { state: AppState; place: Place; theme: Theme; looks: FxValues; lang: Lang; manifest: Manifest | null }) {
  // The 3D diorama of a natural place, lit by the Sun (the next daylight if the clock shows night). A diorama of the
  // view (any place, from minZoom): its square, its buildings and the cartouche on the plinth.
  const [diorama, setDiorama] = useState<{ when: Date; shifted: boolean; view?: { box: [number, number, number, number]; buildings: import('../core/diorama-view').Footprint[]; strata?: string[]; ground?: import('../map/view-queries').Ground } } | null>(null);
  const closeDiorama = useCallback(() => setDiorama(null), []);
  // The floating island's caption: "real cloud inversion, <date>" only at an hour of an inversion in the place's
  // snapshot, "stylised atmosphere" otherwise.
  const [islandLine, setIslandLine] = useState<string>();
  useEffect(() => {
    if (!diorama || !looks.island.enabled) return;
    let gone = false;
    const date = diorama.when.toLocaleDateString(lang === 'ro' ? 'ro-RO' : 'en-GB', { timeZone: place.timezone, day: 'numeric', month: 'short', year: 'numeric' });
    void Promise.all([import('../map/three-layers'), import('../core/island')]).then(async ([tl, isl]) => {
      const snap = await tl.snapshotOf(place);
      if (!gone) setIslandLine(isl.islandCaption(isl.inversionAt(snap, state.t), date, lang));
    });
    return () => { gone = true; };
  }, [diorama, looks.island.enabled, place, state.t, lang]);
  // The plinth's label: the place, the centre, the side and the scale of a 60 cm model, the moment, the sources.
  const dioramaModel = (box: [number, number, number, number], when: Date) => ({
    look: looks.diorama, vitrine: looks.vitrine,
    theme: { ink: theme.palette.ink, paper: theme.palette.bg, accent: theme.palette.accent },
    label: labelLines({ title: place.name[lang], box, lang, modelM: 0.6,
      when: when.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB', { timeZone: place.timezone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      sources: [...new Set([manifest?.[place.sources.buildings ? 'buildings' : '']?.source, 'Mapterhorn (relief)'].filter((x): x is string => !!x))] }),
  });
  // The view's square and buildings, read from the map when the diorama opens (set by MapView).
  const dioramaSource = useRef<((maxKm: number) => { box: [number, number, number, number]; buildings: import('../core/diorama-view').Footprint[]; strata?: string[]; ground?: import('../map/view-queries').Ground } | null) | null>(null);
  return { diorama, setDiorama, closeDiorama, islandLine, dioramaModel, dioramaSource };
}
