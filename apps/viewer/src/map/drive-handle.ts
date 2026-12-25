// Driving and flying talk to the map without React state (60 updates a second). The map fills this handle when
// it is ready; the drive panel and the video export push the vehicle each frame and read the streets and the ground.
import type { Attitude, Segment, Vehicle } from '../core/drive';
import type { StreetInfo } from '../core/street-info';

export interface StreetReadout {
  /** The nearest drivable way, or null between streets. */
  way: StreetInfo | null;
  /** The next pedestrian crossing ahead, or null within 150 m. */
  crossing: { distance: number; signals: boolean; kind: string | null } | null;
  /** The place has a streets source at all (otherwise the readout says so once). */
  mapped: boolean;
  /** Traffic signals within 500 m ahead; null without the streets. */
  signalsAhead?: number | null;
}

export interface DriveFrame {
  kind: import('../core/drive').VehicleKind;
  /** The bicycle from the rider's eye (1.5 m), not chased from behind. */
  pov?: boolean;
  /** The camera's own parameters for this frame (the rider's eye); the kind's chase camera otherwise. */
  view?: import('../core/drive').ChaseParams;
  origin: [number, number];
  state: Vehicle;
  /** Chase the vehicle with the camera (false: the camera stays, the export moves it itself). */
  follow: boolean;
  /** Seconds since the previous frame (the wheels turn by it). */
  dt: number;
  /** The ground's height under the vehicle, for the plane's camera (metres above the sea). */
  ground?: number;
  /** The vehicle's bank and pitch (degrees), and its trail over the last seconds (oldest first). */
  attitude?: Attitude;
  trail?: Vehicle[];
  /** A route to follow, lng / lat: drawn as a ribbon with the share done. */
  route?: [number, number][];
  /** The street's sign over the road ahead: the limit (null = unknown) and the lanes' arrows; none = no sign. */
  sign?: { limit: number | null; lanes: string[][] | null } | null;
}

export interface DriveMap {
  /** Shows the vehicle; null removes it and gives the keyboard back to the map. */
  push: (f: DriveFrame | null) => void;
  /** Puts the chase camera back behind the vehicle (after a look-around). */
  recentre: () => void;
  /** The car roads around a point, in local metres of `origin`, for keeping the car on the street. */
  roads: (origin: [number, number], lng: number, lat: number, radiusM: number) => Segment[];
  /** The basemap's ways as `pick` reads them (2B: the bicycle's), with the width and preference it gives; null skips a way. */
  paths: (origin: [number, number], lng: number, lat: number, radiusM: number, pick: (p: Record<string, unknown>) => { width: number; pref: number } | null) => Segment[];
  /** The ground's height above the sea at a point (0 where the map has no terrain). */
  ground: (lng: number, lat: number) => number;
  /** The drawn road's height at a point (the street surface's carriageway, which stands over the ground), null
   *  where it is not drawn: a vehicle on the road stands on it, not in it. */
  road?: (lng: number, lat: number) => number | null;
  /** The camera's ground (N6): the terrain proxy, smoothed, at a point; the real ground until the proxy is ready. */
  proxyGround: (lng: number, lat: number) => number;
  /** The runways around a point, as local metres of `origin` (the basemap's aeroway lines). */
  /** The basemap's water polygons near a point, in local metres (finish F0: the car does not drive into them). */
  water: (origin: [number, number], lng: number, lat: number, radiusM: number) => import('../core/drive').WaterPolygon[];
  runways: (origin: [number, number], lng: number, lat: number, radiusM: number) => Segment[];
  /** What the street under the car says (N12): speed limit, lanes, turn lanes, surface, the next crossing; from OSM. */
  street: (origin: [number, number], lng: number, lat: number, heading: number) => StreetReadout;
  /** A click on the map while the drive panel is open (null: clicks go back to the map). */
  pick: (cb: ((lng: number, lat: number) => void) | null) => void;
}

export const driveMap: { current: DriveMap | null } = { current: null };
