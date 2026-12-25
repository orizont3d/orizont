// The drive mode's two-wheeler drawn on a story's follow step (follow.vehicle 'bike'), at the
// point the story's clock gives (core/video-timeline.ts rideAt). The camera stays the story's: the vehicle is pushed
// with follow off, and taken away once the step is over. Illustrative, labelled so in the panel's text.
import { driveMap } from './drive-handle';
import { setRideNow } from '../core/car-yield';

let shown = false;
import { DEFAULT_BIKE_MODEL, type BikeModelName } from '../core/cirrus';

let moto = false;
let model: BikeModelName = DEFAULT_BIKE_MODEL;
let distance: number | null = null;
/** The ride's two-wheeler is a motorcycle (follow.vehicle 'moto'). */
export const rideIsMoto = () => moto;
/** Which motorcycle model the step asks for (follow.model; the classic one by default). */
export const rideModel = () => model;
/** The metres ridden at this frame (from the story's time), null when the ride gives none. */
export const rideDistanceM = () => distance;

/** Shows the bike at `at` (or takes it away with null); `dt` turns its wheels. */
export function pushRideBike(at: { lng: number; lat: number; bearing: number; speed: number; moto?: boolean; model?: BikeModelName; distance?: number; lean?: number; trail?: { x: number; y: number; z?: number }[]; line?: [number, number][]; elapsed?: number } | null, dt: number) {
  // The cars keep out of the ride's lane (core/car-yield.ts): the ride as it is at this frame, or none.
  setRideNow(at && at.line && at.line.length > 1 ? { line: at.line, lng: at.lng, lat: at.lat, bearing: at.bearing, distance: at.distance ?? 0, elapsed: at.elapsed ?? 0 } : null);
  const h = driveMap.current;
  if (!h) return;
  if (!at) { if (shown) { shown = false; h.push(null); } return; }
  shown = true;
  moto = !!at.moto;
  model = at.model ?? DEFAULT_BIKE_MODEL;
  distance = at.distance ?? null;
  // On the drawn road's surface where it is drawn (it stands
  // SURFACE_LIFT over the ground and follows it across), on the ground elsewhere.
  const alt = h.road?.(at.lng, at.lat) ?? h.ground(at.lng, at.lat);
  // Cirrus: the bank and the light trail come from the line (core/cirrus-pose.ts); the trail's points carry their
  // height over the road there (stage 4: the tail bar's, leaning).
  const extra = at.lean !== undefined || at.trail ? { attitude: { roll: at.lean ?? 0, pitch: 0 }, trail: (at.trail ?? []).map((p) => ({ x: p.x, y: p.y, alt: alt + (p.z ?? 0), heading: at.bearing, speed: at.speed })) } : {};
  h.push({ kind: 'bike', origin: [at.lng, at.lat], state: { x: 0, y: 0, alt, heading: at.bearing, speed: at.speed }, follow: false, dt, ...extra });
}
