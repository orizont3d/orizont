// Population spikes on the start globe: GHS-POP 2025 summed into 5 km cells (pipeline/pop_spikes.py), drawn as thin
// extruded squares whose height is the number of people. Pure decoding and geometry here.
import type { FeatureCollection } from 'geojson';

/** fx.spikes.*. Off by default. */
export const SPIKES = {
  enabled: false,
  /** Metres of spike per person (linear), or per log10 unit above the threshold (log). */
  scale: 0.25,
  log: false,
  /** The square's side as a share of the 5 km cell. */
  radius: 0.4,
  /** Colours low to high (comma list); empty = the theme's ramp. */
  ramp: '',
  /** The spike fades to its tip (a vertical gradient). */
  tipFade: true,
  opacity: 0.9,
};
export type SpikesLook = typeof SPIKES;

export interface Spike { lng: number; lat: number; people: number }

/** The packed file: int16 lon * 180, int16 lat * 360, uint32 people, little endian. */
export function decodeSpikes(buf: ArrayBuffer): Spike[] {
  const v = new DataView(buf);
  const out: Spike[] = [];
  for (let o = 0; o + 8 <= buf.byteLength; o += 8) out.push({ lng: v.getInt16(o, true) / 180, lat: v.getInt16(o + 2, true) / 360, people: v.getUint32(o + 4, true) });
  return out;
}

/** The spike's height in metres. Log: log10(people / 1000) x scale x 100000 (a decade = 100 km at scale 1). */
export function spikeHeight(people: number, look: Pick<SpikesLook, 'scale' | 'log'>): number {
  if (people <= 0) return 0;
  return look.log ? Math.max(0, Math.log10(people / 1000)) * look.scale * 100000 : people * look.scale;
}

/** Squares of `sideKm` around each cell centre, with the people and the height, for a fill-extrusion layer. */
export function spikeSquares(spikes: Spike[], sideKm: number, look: Pick<SpikesLook, 'scale' | 'log'>): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: spikes.map((s) => {
      const dLat = sideKm / 2 / 111.32, dLng = sideKm / 2 / (111.32 * Math.cos((s.lat * Math.PI) / 180));
      return {
        type: 'Feature' as const,
        properties: { people: s.people, h: Math.round(spikeHeight(s.people, look)) },
        geometry: { type: 'Polygon' as const, coordinates: [[[s.lng - dLng, s.lat - dLat], [s.lng + dLng, s.lat - dLat], [s.lng + dLng, s.lat + dLat], [s.lng - dLng, s.lat + dLat], [s.lng - dLng, s.lat - dLat]]] },
      };
    }),
  };
}
