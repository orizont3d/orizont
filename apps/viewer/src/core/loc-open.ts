// The synthetic place of a point, kept where the app reads its places (core/config.ts `places`, never `placeIds`: it
// is not listed, not searched, not on the globe), with an empty manifest held in memory (@orizont3d/data/manifest
// putMemoryManifest), so nothing ever asks for data/loc-.../manifest.json. The nearest town arrives later
// (core/loc-point.ts) and replaces the place by the same id. Loaded with the lazy chunk of app/loc-view.tsx only; the
// first screen reads the store (core/loc-store.ts).
import { memoryManifest, putMemoryManifest, type Manifest } from '@orizont3d/data/manifest';
import { places } from './config';
import { locOf, type Loc } from './loc-link';
import { locFromId, locId, locPlace, type LocPlace } from './loc-place';
import { heldLoc, holdLoc, type NearestState } from './loc-store';

/** The web mercator limit: the flat map has no point above it, so a click or a typed point is held there. */
export const MERCATOR_MAX_LAT = 85.0511;
export const locAt = (lat: number, lon: number): Loc | null =>
  Number.isFinite(lat) ? locOf(Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat)), lon) : null;

export { heldLoc, locVersion, subscribeLoc, type HeldLoc, type NearestState } from './loc-store';

/** Puts (or replaces) a point's place in the app's places; `manifest`: the figures its story reads (default: none). */
export function putLocPlace(lp: LocPlace, opts: { nearest?: NearestState; manifest?: Manifest } = {}): LocPlace {
  const id = lp.place.id;
  places[id] = lp.place;
  if (opts.manifest || !memoryManifest(id)) putMemoryManifest(id, opts.manifest ?? {});
  holdLoc(id, { lp, nearest: opts.nearest ?? heldLoc(id)?.nearest ?? 'pending' });
  return lp;
}

/** The place of a point: the one already held, else a new one named by its coordinates until the index answers. */
export function locPlaceFor(loc: Loc): LocPlace {
  const at = locOf(loc.lat, loc.lon);
  if (!at) throw new Error(`not a point on the globe: ${loc.lat}, ${loc.lon}`);
  const had = heldLoc(locId(at));
  return had ? had.lp : putLocPlace(locPlace(at, null));
}

/** The point of a `loc-` place id, else null. */
export const locOfPlace = (id: string | null | undefined): Loc | null => (id ? locFromId(id) : null);
