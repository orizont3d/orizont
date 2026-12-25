import { useRef, useState } from 'react';
import { type ReportCapture } from '../ui/incubator-tools';
import type { AppState } from '../core/types';
import { current } from '../core/sun';
import { text } from '../i18n';
import type { FxValues } from '../core/fx';
import type { Lang, Place } from '../core/types';


/** The place report: the map captured as it is, then the printable report over the app. */
export function usePlaceReport({ state, place, looks, lang }: { state: AppState; place: Place; looks: FxValues; lang: Lang }) {
  // The place report: the map is captured as it is, then the printable report opens over the app.
  const snapshot = useRef<(() => Promise<string | null>) | null>(null);
  const [report, setReport] = useState<{ image: string | null; when: string; made: Date; capture?: ReportCapture } | null>(null);
  const openReport = async () => {
    const image = (await snapshot.current?.()) ?? null;
    const c = current(place, state.t);
    setReport({ image, made: new Date(), when: `${String(c.hours).padStart(2, '0')}:${String(c.minutes).padStart(2, '0')}`,
      capture: { cam: state.cam ?? { lng: place.center[0], lat: place.center[1], ...place.camera }, mapWidth: document.querySelector<HTMLElement>('.map')?.clientWidth || 1, clock: state.t, timeZone: place.timezone, drawnBy: looks.cards.drawnBy, projection: state.projection === 'globe' ? (text(lang, 'shell.globe')) : 'Web Mercator (EPSG:3857)' } });
  };
  return { snapshot, report, setReport, openReport };
}
