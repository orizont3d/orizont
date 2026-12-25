// The water by class: with a ramp, streams take its shallow end and rivers its deep end, as valid MapLibre style;
// without one, the theme's single blue as before.
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { modules } from './modules';
import { resolveTheme, themeAsShown } from './config';

const ape = modules.ape;
const paintOf = (layers: ReturnType<typeof ape.layers>, id: string) => (layers.find((l) => l.id === id) as unknown as { paint: Record<string, unknown> }).paint;

describe('water by class', () => {
  it('ocean shallows on civic: stream shallow, river deep, lakes deep-ish; a valid style', () => {
    const layers = ape.layers(themeAsShown('civic', 'apa-mica'));
    const line = paintOf(layers, 'ape')['line-color'] as unknown[];
    expect(line.slice(0, 2)).toEqual(['match', ['get', 'kind']]);
    expect(line[line.indexOf('parau') + 1]).toBe('#6a9e9a');
    // The draft's own steps: a small river #367d89, the Somes #23697a (rivers here), the Hudson's width #146584 deeper still.
    expect(line[line.indexOf('canal') + 1]).toBe('#367d89');
    expect(line[line.indexOf('rau') + 1]).toBe('#23697a');
    expect(paintOf(layers, 'ape-lacuri')['fill-opacity']).toBe(0.85);
    const style = { version: 8, sources: { water: { type: 'vector', tiles: ['https://example.org/{z}/{x}/{y}.pbf'] } }, layers, glyphs: 'https://example.org/{fontstack}/{range}.pbf' };
    expect(validateStyleMin(style as never)).toEqual([]);
  });

  it('pixel water on the toy town: its shallow steps for streams, its deep ones for rivers', () => {
    const line = paintOf(ape.layers(themeAsShown('jucarie', 'apa-pixel')), 'ape')['line-color'] as unknown[];
    expect(line[line.indexOf('parau') + 1]).toBe('#43e0e6');
    expect(line[line.indexOf('rau') + 1]).toBe('#26bde3');
  });

  it('no ramp: the theme blue, as before', () => {
    expect(paintOf(ape.layers(resolveTheme('civic')), 'ape')['line-color']).toBe('#1f7fb0');
  });
});
