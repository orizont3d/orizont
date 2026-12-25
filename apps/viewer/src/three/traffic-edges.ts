// The simulated traffic of one edge, in the terms of the night-light ribbons of roads.ts. The edge series come from
// the SUMO scenario (pipeline/sources/traffic_sumo.py: edge-flow.json, every 60 s); this file only reads them. A
// SCENARIO, NOT A MEASUREMENT: the demand is a model (see the manifest). Pure functions, no clock of their own:
// `trafficFlowAt(flow, edgeId, t)` gives the same answer for the same t, in Play and in the export.
import { trafficFlow } from './roads';

export interface EdgeSeries {
  id: string;
  /** The OSM way the edge comes from (a negative SUMO id is the way's opposite direction). */
  osm: number | null;
  name: string;
  lanes: number;
  length: number;
  free_kmh: number;
  /** Centre line in lon/lat, in the driving direction. */
  coords: [number, number][];
  /** Per minute from `t0`: vehicles per hour that left the edge, vehicles per km per lane, mean speed in km/h. */
  flow: number[];
  dens: number[];
  speed: number[];
}
export interface EdgeFlowFile { t0: number; step: number; n: number; edges: EdgeSeries[] }
export interface TrafficLook { share: number; pace: number; slot: number }

/** The shader's metres of lane per car, bumper to bumper and when quiet (city-shaders.ts ROAD_FRAG, trafficFlow). */
export const SLOT_MIN = 8;
export const SLOT_MAX = 18;

/** What a density (vehicles per km per lane) and a mean speed mean for a ribbon: the shader puts one car in a slot with
 *  the probability `share`, so density = share / slot; pace = speed / free speed. The same rule as `flow_to_look` in the
 *  pipeline (tested on both sides with the same numbers). */
export function trafficLookAt(densPerLane: number, speedKmh: number, freeKmh: number): TrafficLook {
  const d = Math.max(densPerLane, 0);
  const slot = d > 0 ? Math.min(SLOT_MAX, Math.max(SLOT_MIN, 1000 / d)) : SLOT_MAX;
  const share = Math.min(1, (d * slot) / 1000);
  const pace = freeKmh > 0 ? Math.min(1, Math.max(0.2, speedKmh / freeKmh)) : 1;
  return { share: Math.round(share * 1000) / 1000, pace: Math.round(pace * 1000) / 1000, slot: Math.round(slot * 10) / 10 };
}

/** The look of an edge at time `t` (seconds since midnight): the minute it falls in, no interpolation (the series is a
 *  60 s mean). Outside the simulated window, or for an unknown edge: null, and the caller keeps the hourly model
 *  (`trafficFlow(trafficShare(hour))` of roads.ts). */
export function trafficFlowAt(file: EdgeFlowFile, index: Map<string, EdgeSeries>, edgeId: string, t: number): TrafficLook | null {
  const e = index.get(edgeId);
  if (!e) return null;
  const k = Math.floor((t - file.t0) / file.step);
  if (k < 0 || k >= file.n) return null;
  return trafficLookAt(e.dens[k], e.speed[k] > 0 ? e.speed[k] : e.free_kmh, e.free_kmh);
}

export function indexEdges(file: EdgeFlowFile): Map<string, EdgeSeries> {
  return new Map(file.edges.map((e) => [e.id, e]));
}

/** For a ribbon with no simulated edge (a small street that the scenario leaves empty): the hourly model's look, so a
 *  scene can mix both. */
export function fallbackLook(share: number): TrafficLook {
  const f = trafficFlow(share);
  return { share, pace: f.pace, slot: f.slot };
}
