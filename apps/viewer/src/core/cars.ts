// The cars as objects: the same traffic model as the stripes in the road shader (a model by
// the hour, NOT measured: trafficShare, trafficFlow, laneLayout in three/roads.ts), each car a small low-poly body in a
// sober colour moving along its lane. The line, the lanes and the side of the road follow the basemap road; how many
// cars and how fast is the model's. Labelled as such wherever it shows.
export interface CarsLook {
  enabled: boolean; speed: number; max: number;
  /** The following engine (core/traffic-engine.ts: gaps, even braking, no collisions) and the exhaust particles
   *  (three/particles.ts, one draw); both off = the flow and the cars as before. */
  engine?: boolean; exhaust?: boolean;
  /** A scale on the hour's share of cars (1 = as modelled; the utopian city has fewer). */
  share?: number;
  /** A car-shaped body (bevelled, a glass house, tyres), real colours by the European fleet, cars in groups with
   *  gaps and uneven spacing (core/transit.ts), instead of the two boxes in the sober set. */
  realistic?: boolean;
  /** The share of the cars drawn as yellow taxis, 0..1; decorative, by each car's own
   *  seed (the same car the same colour at every frame, so a clip is the same at every export). 0 = none. */
  taxiShare?: number;
  /** False = at a
   *  dead end a car leaves (as where the loaded data ends) instead of turning back. */
  uTurn?: boolean;
  /** True = these cars stay beside the scenario's own vehicles instead of standing down; the step labels them
   *  "Illustrative traffic". */
  withScenario?: boolean;
  /** Head lamps and tail lamps on each car, for a night scene. */
  lights?: boolean;
  /** Illustrative queues, bumper to bumper and crawling (core/car-queue.ts); the moving cars keep out of the queued
   *  lanes. */
  queues?: import('./car-queue').CarQueue[];
  /** Parked rows along the kerb (the same lines, standing: crawl 0), their lamps off. */
  parked?: import('./car-queue').CarQueue[];
  /** The lane store's file (core/lane-store.ts): the moving cars run on its traffic lanes only (the street step). */
  lanes?: string;
  /** Cars on timed lines in the step's own seconds (the lead car the motorcycle follows over the crossing). */
  escorts?: { line: [number, number][]; times: number[]; palette?: 'dark'; /** shown from this step second on */ from?: number }[];
}
export const CARS: CarsLook = { enabled: false, speed: 9, max: 2500, share: 1, realistic: false, engine: false, exhaust: false, taxiShare: 0, uTurn: true, withScenario: false, lights: false };

/** The taxis' yellow, and whether a car is one: `rand` its own 0..1, `share` the look's. */
export const TAXI_YELLOW = '#f2c21a';
export const isTaxi = (rand: number, share: number | undefined): boolean => !!share && share > 0 && rand < Math.min(1, share);

/** Sober body colours (white, silver, black, dark blue, dark red, a yellow cab), by a car's seed. */
export const CAR_COLOURS = ['#dcdedf', '#8c9196', '#1f2124', '#2f3f5e', '#6e2321', '#e2b52e'];
export const carColour = (seed: number) => CAR_COLOURS[Math.min(CAR_COLOURS.length - 1, Math.floor(seed * CAR_COLOURS.length))];

/** Where a car of a lane is at time `t` along a line `length` metres long: slot i of `slot` metres, moving at
 *  `speed` x `pace` m/s, wrapping round; null when the slot is empty at this traffic share (by the slot's own seed). */
export function carAt(i: number, slot: number, length: number, t: number, speed: number, pace: number, share: number, seed: number): number | null {
  if (length <= 0 || slot <= 0 || seed >= share) return null;
  const s = (i * slot + t * speed * pace) % length;
  return s < 0 ? s + length : s;
}

/** The zoom from
 *  which the cars are drawn as objects (three/cars-layer.ts) and, where they are on, the road shader's moving bands
 *  (three/city-layer.ts, the hour's traffic as stripes / light streams) are not. Near zoom 16 a 4.4 m car is ~4 px
 *  long on a 1080 px frame: below it the bands read the traffic better, above it only real cars show. */
export const CARS_ONLY_ZOOM = 16;
/** Whether the road shader's moving bands are drawn: always without the cars, and below CARS_ONLY_ZOOM with them. */
export const trafficBandsShown = (carsOn: boolean, zoom: number) => !carsOn || zoom < CARS_ONLY_ZOOM;

/** The layer the cars go before, so the road names and
 *  shields (OpenMapTiles `transportation_name`) stay under them: the first layer after the last road label, or
 *  `fallback` (the first label) when the style has none. The other labels (places, POIs) still go over the cars. */
export function carsBefore(layers: { id: string; type: string; 'source-layer'?: unknown }[], fallback?: string): string | undefined {
  let last = -1;
  layers.forEach((l, i) => { if (l.type === 'symbol' && l['source-layer'] === 'transportation_name') last = i; });
  if (last < 0) return fallback;
  const fb = fallback ? layers.findIndex((l) => l.id === fallback) : -1;
  if (fb > last) return fallback;
  for (let i = last + 1; i < layers.length; i++) if (layers[i].type === 'symbol' && !String(layers[i].id).startsWith('three:')) return layers[i].id;
  return undefined;
}
