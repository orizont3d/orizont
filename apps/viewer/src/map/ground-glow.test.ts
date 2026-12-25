// Finish F9: the ground glow copies its line's source, filter and colour, and is valid MapLibre.
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { glowOf } from './ground-glow';

describe('the line that lights the ground', () => {
  it('copies the line and widens it into a faint blurred glow', () => {
    const line = { id: 'od:transport', type: 'line', source: 's', 'source-layer': 'lines', filter: ['==', ['get', 'mode'], 'bus'], paint: { 'line-color': ['get', 'colour'] } } as never;
    const g = glowOf(line, { width: 36, opacity: 0.22 });
    expect(g.id).toBe('od:transport-ground');
    expect(g.filter).toEqual(['==', ['get', 'mode'], 'bus']);
    expect(g.paint?.['line-color']).toEqual(['get', 'colour']);
    const style = { version: 8, sources: { s: { type: 'vector', tiles: ['https://example.org/{z}/{x}/{y}.pbf'] } }, layers: [g] };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
  });
});
