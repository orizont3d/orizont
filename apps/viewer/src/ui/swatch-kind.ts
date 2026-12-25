// Which swatch a legend item gets: stated by the item, else inferred from the first module layer in that colour.
import type { LayerSpecification } from 'maplibre-gl';
import type { LegendItem } from '../core/module';

export type SwatchKind = 'line' | 'dashed' | 'dotted' | 'point' | 'fill' | 'cased';

export function swatchKind(item: LegendItem, layers: LayerSpecification[]): SwatchKind {
  if (item.kind) return item.kind;
  const paintOf = (l: LayerSpecification) => ('paint' in l ? (l.paint as Record<string, unknown>) : {});
  const line = layers.find((l) => l.type === 'line' && paintOf(l)['line-color'] === item.color);
  if (line) return paintOf(line)['line-dasharray'] ? 'dashed' : 'line';
  if (layers.some((l) => l.type === 'circle' && paintOf(l)['circle-color'] === item.color)) return 'point';
  return 'fill';
}

