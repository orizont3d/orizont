// The state of the "Study this place" card (F5): the clicked point, the gazetteer read once (the app's own file, only on
// the first click, only with ?global=1) and the card composed from them. Without the parameter nothing here runs.
import { useCallback, useMemo, useState } from 'react';
import { dataUrl } from '@orizont3d/data/data';
import { indexPath, type IndexRow } from '../core/any-city';
import { studyCard, type KnownPlace, type StudyCard } from '../core/study-place';
import type { Place } from '../core/types';

export const knownPlaces = (places: Record<string, Place>): KnownPlace[] =>
  Object.values(places).map((p) => ({ id: p.id, name: p.name, bbox: p.bbox, hasLst: !!p.sources.lst }));

let gazetteer: Promise<IndexRow[] | null> | null = null;
/** The app's own gazetteer, read once; null when it is not there (the card then uses coordinates). */
const readGazetteer = (): Promise<IndexRow[] | null> =>
  (gazetteer ??= fetch(dataUrl(indexPath())).then((r) => (r.ok ? (r.json() as Promise<IndexRow[]>) : null)).catch(() => null));

export function useStudyPlace(enabled: boolean, places: Record<string, Place>) {
  const [point, setPoint] = useState<{ lng: number; lat: number; rows: IndexRow[] | null } | null>(null);
  const known = useMemo(() => knownPlaces(places), [places]);
  const onPoint = useCallback((lng: number, lat: number) => {
    if (!enabled) return;
    setPoint({ lng, lat, rows: null });                                       // the card opens at once, with coordinates
    void readGazetteer().then((rows) => setPoint((p) => (p && p.lng === lng && p.lat === lat ? { ...p, rows } : p)));
  }, [enabled]);
  const card: StudyCard | null = useMemo(() => (point ? studyCard(point.lng, point.lat, point.rows, known) : null), [point, known]);
  return { card, onPoint: enabled ? onPoint : undefined, close: useCallback(() => setPoint(null), []) };
}
