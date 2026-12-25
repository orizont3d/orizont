import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** The 1.7 m figure for scale, while a step's fx.scaleFigure is on (three/scale-figure-layer.ts). */
const figureOf = new WeakMap<MLMap, import('../../three/scale-figure-layer').ScaleFigureLayer>();
export async function setScaleFigure(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).scaleFigure;
  const has = figureOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:scale-figure')) m.removeLayer('three:scale-figure'); figureOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:scale-figure')) m.addLayer(has, before); return; }
  const { ScaleFigureLayer } = await import('../../three/scale-figure-layer');
  if (figureOf.get(m) || !m.getStyle()) return;
  const layer = new ScaleFigureLayer(look);
  m.addLayer(layer, before);
  figureOf.set(m, layer);
}
