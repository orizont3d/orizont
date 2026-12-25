import { describe, expect, it } from 'vitest';
import { ensureDayLayers, type DayMap } from './day-layers';

const fake = (type: string, have: string[]) => {
  const ids = new Set(have); let proj = type;
  const m: DayMap = { getLayer: (id) => (ids.has(id) ? {} : undefined), getProjection: () => ({ type: proj }), setProjection: (p) => { proj = p.type; } };
  return { m, ids, proj: () => proj };
};
const layers = (f: { ids: Set<string> }, order: string[]) => ['fx:sky-image', 'fx:windgl', 'fx:sky-sparkle', 'fx:distorted-pixels'].map((id) => ({ id, wanted: id !== 'fx:sky-sparkle', add: () => { f.ids.add(id); order.push(id); } }));

describe('the story 25 layers and projection come back after a style reload', () => {
  it('a reloaded style without them: each wanted layer added once, in order; the step projection set', () => {
    const f = fake('globe', []), order: string[] = [];
    expect(ensureDayLayers(f.m, layers(f, order), 'mercator')).toEqual(['projection mercator', 'add fx:sky-image', 'add fx:windgl', 'add fx:distorted-pixels']);
    expect(f.proj()).toBe('mercator');
    expect(ensureDayLayers(f.m, layers(f, order), 'mercator')).toEqual([]);   // idempotent
    expect(order).toEqual(['fx:sky-image', 'fx:windgl', 'fx:distorted-pixels']);
  });
  it('a step without a projection of its own leaves the map as it is', () => {
    const f = fake('globe', ['fx:windgl']);
    expect(ensureDayLayers(f.m, [], undefined)).toEqual([]);
    expect(f.proj()).toBe('globe');
  });
});

describe('a style reload in the middle of a step', () => {
  const at = (type: string, zoom: number) => { let proj = type; return { m: { getLayer: () => ({}), getProjection: () => ({ type: proj }), setProjection: (p: { type: string }) => { proj = p.type; }, getZoom: () => zoom } as never, proj: () => proj }; };
  it('brings the step projection back at a step zoom', () => {
    const f = at('globe', 3.8);
    ensureDayLayers(f.m, [], 'mercator');
    expect(f.proj()).toBe('mercator');
  });
  it('leaves the campaign fly-out on its globe (under zoom 3.3)', () => {
    const f = at('globe', 2.4);
    ensureDayLayers(f.m, [], 'mercator');
    expect(f.proj()).toBe('globe');
  });
});
