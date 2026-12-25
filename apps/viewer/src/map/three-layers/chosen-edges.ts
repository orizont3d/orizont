import { type FxValues } from '../../core/fx';
import { type Map as MLMap } from 'maplibre-gl';

/** The buildings' grey when fx.extrusion.mode is 'grey' (the Three roofs and facades, one tone). */
export const GREY = '#aab0b8';


// The lit windows (Three.js, its own chunk): one per map, added on the night theme when the 3D buildings are on.
export type Windows = { setTime: (share: number, night: number, traffic?: number) => void; setLook: (fx: FxValues) => void; setSky: (fog: string) => void; /** The haze toward the sun (core/aerial-sun.ts). */ setAerialSun?: (v: import('../../core/aerial-sun').SunwardUniformValues | null) => void; setColors: (c: { warm: string; cool: string }, windows: boolean) => void; setWindowColors: (warm: string, cool: string) => void; setInk: (ink: import('../../core/ink').Ink | null, sun?: [number, number, number]) => void; setWet: (wet: boolean) => void; setHidden: (ids: string[]) => void; setChosen: (id: string | null, color: string, width: number) => void; setWindowsElsewhere: (on: boolean) => void; setBuildingStyle: (look: import('../../core/building-style').BuildingStyle, extrusionMode: string, sun?: [number, number, number]) => void };
export type FogLayer = import('../../three/height-fog-layer').HeightFogLayer;
export const fogOf = new WeakMap<MLMap, FogLayer>();
export type BloomL = import('../../three/bloom-layer').BloomLayer;
export const bloomOf = new WeakMap<MLMap, BloomL>();
export type CloudL = import('../../three/cloud-layer').CloudLayer;
export const cloudsOf = new WeakMap<MLMap, CloudL>();
export const windowsOf = new WeakMap<MLMap, Windows>();

/** The chosen building's edges in the city layer (F14), kept for a city layer that arrives later. */
export const chosenEdgesOf = new WeakMap<MLMap, { id: string | null; color: string; width: number }>();
export function setChosenEdges(m: MLMap, id: string | null, color: string, width: number) {
  chosenEdgesOf.set(m, { id, color, width });
  windowsOf.get(m)?.setChosen(id, color, width);
}
