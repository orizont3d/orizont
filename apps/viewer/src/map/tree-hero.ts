// The trees as a step's main image (core/tree-hero.ts). The trees module's forests, crowns and mapped trees are drawn
// once more inside the step's areas, each copy above its own layer with that layer's own colour, size and blur, its
// opacity rising on the clip's clock (Play and the export; 1 on the live map and under reduced motion).
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { HERO_LAYERS, heroFilter, heroOpacity, onTreeHero, treeHeroNow } from '../core/tree-hero';
import type { Theme } from '../core/types';

const keys = new WeakMap<MLMap, string>();

function drop(m: MLMap) {
  for (const l of HERO_LAYERS) if (m.getLayer(l.id)) m.removeLayer(l.id);
  keys.delete(m);
}

export function setTreeHeroLook(m: MLMap, theme: Theme) {
  const look = fxOf(theme).treeHero;
  if (!look.enabled || !m.getLayer('od:copaci')) { drop(m); onTreeHero(null); return; }
  const key = JSON.stringify([look.areas, theme.id]);
  if (keys.get(m) !== key || HERO_LAYERS.some((l) => m.getLayer(l.of) && !m.getLayer(l.id))) {
    drop(m);
    for (const l of HERO_LAYERS) {
      const own = m.getLayer(l.of);
      if (!own) continue; // a place without the canopy layer has only the mapped trees
      const spec = m.getStyle().layers.find((x) => x.id === l.of) as { source?: string; 'source-layer'?: string; filter?: unknown; paint?: Record<string, unknown> } | undefined;
      if (!spec?.source) continue;
      const filter = heroFilter(spec.filter ?? null, look.areas);
      m.addLayer({
        id: l.id, type: 'circle', source: spec.source, ...(spec['source-layer'] ? { 'source-layer': spec['source-layer'] } : {}), ...(filter ? { filter } : {}),
        paint: { 'circle-color': spec.paint?.['circle-color'] ?? '#59c27a', 'circle-radius': spec.paint?.['circle-radius'] ?? 3, 'circle-blur': spec.paint?.['circle-blur'] ?? 0.6, 'circle-opacity': 0, 'circle-opacity-transition': { duration: 0, delay: 0 } },
      } as never, m.getLayer(l.before) ? l.before : undefined);
    }
    keys.set(m, key);
  }
  const paint = (g: number) => { for (const l of HERO_LAYERS) if (m.getLayer(l.id)) m.setPaintProperty(l.id, 'circle-opacity', heroOpacity(look, g)); };
  paint(treeHeroNow());
  onTreeHero((g) => { if (m.getStyle()) paint(g); });
}
