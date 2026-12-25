// With the point's own map on, a search pick outside the open place's box opens that point as a click anywhere does
// (app/loc-view.tsx openPoint: its name with the county, the layers that have data there, the theme kept); inside the
// box it stays a camera move. On a point's own place any pick opens the next point, as a click on its map does
// (app/loc-view.tsx LocWatch). A pick that names a place of ours goes there as before.
import { isLocId } from './loc-id';

export function pickOpensPoint(at: { lng: number; lat: number; place?: string }, open: { id: string; bbox: [number, number, number, number] } | null | undefined, locOn: boolean): boolean {
  if (!locOn || at.place || !Number.isFinite(at.lng) || !Number.isFinite(at.lat)) return false;
  if (!open || isLocId(open.id)) return true;
  const [w, s, e, n] = open.bbox;
  return !(at.lng >= w && at.lng <= e && at.lat >= s && at.lat <= n);
}
