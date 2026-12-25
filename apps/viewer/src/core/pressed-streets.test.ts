import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { setPressedStreets } from '../map/pressed-streets';

describe('the pressed streets', () => {
  it('adds valid layers over the photo and removes them without it', () => {
    const layers: Record<string, unknown>[] = [];
    const ids = new Set<string>(['od:ortofoto']);
    const m = {
      getLayer: (id: string) => (ids.has(id) ? { id } : undefined),
      getStyle: () => ({ sources: { openmaptiles: { type: 'vector' } }, layers: [] }),
      addLayer: (l: Record<string, unknown>) => { layers.push(l); ids.add(l.id as string); },
      removeLayer: (id: string) => { ids.delete(id); },
    };
    setPressedStreets(m as never);
    expect(layers.map((l) => l.id)).toEqual(['fx:pressed-dark', 'fx:pressed-light', 'fx:pressed-boundary-shade', 'fx:pressed-boundary']);
    const style = { version: 8, sources: { openmaptiles: { type: 'vector', tiles: ['https://e.org/{z}/{x}/{y}.pbf'] } }, layers };
    expect(validateStyleMin(style as never)).toEqual([]);
    ids.delete('od:ortofoto');
    setPressedStreets(m as never);
    expect([...ids]).toEqual([]);
  });
});
