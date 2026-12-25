// The sea of sound's data: the place's noise grid, loaded once, and the value range chosen on the histogram
// slider, shared by the volume on the map and its panel.
import { dataUrl } from '@orizont3d/data/data';
import { readGrid, type NoiseGrid } from '../core/noise-volume';

const grids = new Map<string, Promise<NoiseGrid | null>>();
export function loadNoiseGrid(placeId: string): Promise<NoiseGrid | null> {
  if (!grids.has(placeId)) {
    const p = Promise.all([fetch(dataUrl(`data/${placeId}/noise-grid.json`)), fetch(dataUrl(`data/${placeId}/noise-grid.bin`))])
      .then(async ([h, b]) => (h.ok && b.ok ? readGrid(await h.json(), await b.arrayBuffer()) : null)).catch(() => null);
    grids.set(placeId, p);
    void p.then((g) => { if (!g && grids.get(placeId) === p) grids.delete(placeId); });
  }
  return grids.get(placeId)!;
}

let range: [number, number] = [50, 95];
const listeners = new Set<(r: [number, number]) => void>();
export const volumeRange = () => range;
export function setVolumeRange(r: [number, number]) { range = r; listeners.forEach((f) => f(r)); }
export function onVolumeRange(f: (r: [number, number]) => void) { listeners.add(f); return () => { listeners.delete(f); }; }
