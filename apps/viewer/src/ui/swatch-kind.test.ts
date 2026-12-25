// Legend swatches look like the thing they stand for, inferred from the module's layers.
import { describe, expect, it } from 'vitest';
import type { LayerSpecification } from 'maplibre-gl';
import { swatchKind } from './swatch-kind';

const layers = [
  { id: 'a', type: 'line', source: 's', paint: { 'line-color': '#111111' } },
  { id: 'b', type: 'line', source: 's', paint: { 'line-color': '#222222', 'line-dasharray': [2, 2] } },
  { id: 'c', type: 'circle', source: 's', paint: { 'circle-color': '#333333' } },
] as LayerSpecification[];
const item = (color: string, kind?: 'fill') => ({ label: { ro: '', en: '' }, color, kind });

describe('swatchKind', () => {
  it('infers line, dashed line, point and falls back to fill', () => {
    expect(swatchKind(item('#111111'), layers)).toBe('line');
    expect(swatchKind(item('#222222'), layers)).toBe('dashed');
    expect(swatchKind(item('#333333'), layers)).toBe('point');
    expect(swatchKind(item('#444444'), layers)).toBe('fill');
  });
  it('respects an explicit kind', () => {
    expect(swatchKind(item('#111111', 'fill'), layers)).toBe('fill');
  });
});
