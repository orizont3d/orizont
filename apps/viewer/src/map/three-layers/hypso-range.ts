import { type Map as MLMap } from 'maplibre-gl';
import { heightRange } from '../../core/hypso';
import { fxOf } from '../../core/fx';
import { latest } from './road-effects';

/** The lowest ground around the view's centre (9 x 9 samples over 6 km): the valley floor the fog pools on. */
/** The heights in view for the hypsometric stretch: a 9 x 9 grid over the visible bounds, 3D terrain only. */
export function hypsoRange(m: MLMap) {
  if (!m.getTerrain()) return null;
  const b = m.getBounds();
  const samples: number[] = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const e = m.queryTerrainElevation([b.getWest() + ((b.getEast() - b.getWest()) * i) / 8, b.getSouth() + ((b.getNorth() - b.getSouth()) * j) / 8]);
    if (e !== null && e !== undefined) samples.push(e);
  }
  return heightRange(samples, fxOf(latest(m).theme).hypso.clip);
}
