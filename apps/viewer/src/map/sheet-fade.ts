// The historic sheets' raster layers (the istorie-* modules) at the clip's opacity (core/sheet-fade.ts), their
// own back when the fade ends.
import type { Map as MLMap } from 'maplibre-gl';
import { onSheetFade } from '../core/sheet-fade';

const own = new WeakMap<MLMap, Map<string, unknown>>();
export function wireSheetFade(m: MLMap) {
  onSheetFade((k) => {
    if (!m.getStyle()) return;
    let base = own.get(m); if (!base) { base = new Map(); own.set(m, base); }
    for (const l of m.getStyle()!.layers) {
      if (l.type !== 'raster' || !/^istorie/.test(l.id)) continue;
      if (k === null) { if (base.has(l.id)) { m.setPaintProperty(l.id, 'raster-opacity', base.get(l.id) as never); base.delete(l.id); } continue; }
      if (!base.has(l.id)) base.set(l.id, m.getPaintProperty(l.id, 'raster-opacity') ?? 1);
      m.setPaintProperty(l.id, 'raster-opacity', k);
    }
  });
}
