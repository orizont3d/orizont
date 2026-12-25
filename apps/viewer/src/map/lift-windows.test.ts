// The windows layer must sit over the module's building
// extrusions, whatever addModules did to the order.
import { describe, expect, it } from 'vitest';
import { liftWindows } from './lift-windows';

function fakeMap(order: string[], types: Record<string, string>) {
  const moves: [string, string | undefined][] = [];
  return {
    order, moves,
    getLayersOrder: () => order,
    getLayer: (id: string) => (order.includes(id) ? { id, type: types[id] ?? 'custom' } : undefined),
    moveLayer: (id: string, before?: string) => { moves.push([id, before]); const i = order.indexOf(id); order.splice(i, 1); const j = before ? order.indexOf(before) : order.length; order.splice(j, 0, id); },
  };
}
const T = { 'od:cladiri-3d': 'fill-extrusion', 'od:relief-umbra': 'fill-extrusion', 'fx:blue-hour': 'fill-extrusion', 'od:cards:block': 'fill', 'label': 'symbol' };

describe('liftWindows', () => {
  it('moves the windows to right over the highest module extrusion when they are under it', () => {
    const m = fakeMap(['bg', 'three:street-lamps', 'three:city', 'three:reflections', 'od:relief-umbra', 'od:cladiri-3d', 'three:bloom', 'od:cards:block', 'label'], T);
    expect(liftWindows(m)).toBe(true);
    expect(m.order).toEqual(['bg', 'three:street-lamps', 'three:reflections', 'od:relief-umbra', 'od:cladiri-3d', 'three:city', 'three:bloom', 'od:cards:block', 'label']);
    expect(m.moves).toEqual([['three:city', 'three:bloom']]);
  });
  it('leaves the order alone when the windows are already over the extrusions (the first load)', () => {
    const m = fakeMap(['bg', 'od:relief-umbra', 'od:cladiri-3d', 'od:cards:block', 'three:city', 'label'], T);
    expect(liftWindows(m)).toBe(false);
    expect(m.moves).toEqual([]);
  });
  it('goes to the top when the extrusion is the last layer, and does nothing without the windows', () => {
    const m = fakeMap(['bg', 'three:city', 'od:cladiri-3d'], T);
    expect(liftWindows(m)).toBe(true);
    expect(m.order).toEqual(['bg', 'od:cladiri-3d', 'three:city']);
    expect(liftWindows(fakeMap(['bg', 'od:cladiri-3d'], T))).toBe(false);
  });
  it('does not count a module fill or a non-module extrusion as the extrusion to pass', () => {
    const m = fakeMap(['bg', 'od:cladiri-3d', 'three:city', 'od:cards:block', 'fx:blue-hour'], T);
    expect(liftWindows(m)).toBe(false);
  });
});
