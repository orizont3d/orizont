// The mapped paving at street zoom (three/paving-layer.ts), while fx.paving is on and the place has it.
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { discFromFx, discKey } from '../core/disc-clip';
import { dataUrl } from '@orizont3d/data/data';

const builtDisc = new WeakMap<MLMap, string>();
const layers = new WeakMap<MLMap, import('../three/paving-layer').PavingLayer>();
export async function setPaving(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).paving;
  const src = place.sources.paving;
  if (!look.enabled || !src) { if (m.getLayer('three:paving')) m.removeLayer('three:paving'); layers.delete(m); return; }
  const disc = discFromFx(fxOf(theme));
  if (layers.get(m) && builtDisc.get(m) !== discKey(disc)) { if (m.getLayer('three:paving')) m.removeLayer('three:paving'); layers.delete(m); }
  const has = layers.get(m);
  if (has) { has.setLook(look); if (!m.getLayer('three:paving')) m.addLayer(has, before); return; }
  const { PavingLayer, pavedAreas, pavedInDisc } = await import('../three/paving-layer');
  const fc = await fetch(dataUrl(src.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!fc || !m.getStyle() || layers.get(m)) return;
  builtDisc.set(m, discKey(disc));
  const layer = new PavingLayer(pavedInDisc(pavedAreas(fc), disc), look);
  m.addLayer(layer, before);
  layers.set(m, layer);
}
