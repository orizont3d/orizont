// The tunnels on the 3D terrain. MapLibre drapes every line on the terrain, so the basemap's tunnel lines run over the
// hill the tunnel goes through, as if they were roads on it. With a terrain they are MARKED (faded to a share of their
// opacity, the cartographic convention of a hidden way), without one they are as the style has them. The Three layers
// (the street surface, the traffic streams, the cars, the transit) leave the tunnels out already. A theme that hides
// them (visibility none, e.g. zi-copaci) keeps them hidden: only the opacity is touched, and only where it is a plain
// number (a zoom expression cannot be multiplied: that layer is left as the style has it).
import type { Map as MLMap } from 'maplibre-gl';

/** The share of its opacity a tunnel line keeps on the terrain. */
export const TUNNEL_ON_TERRAIN = 0.35;

interface LayerLike { id: string; type: string; filter?: unknown; 'source-layer'?: string }

/** The basemap's tunnel lines: an id starting tunnel (OpenMapTiles styles: positron, liberty, bright) or a
 *  transportation line whose filter asks brunnel = tunnel. Pure. */
export function tunnelLayerIds(layers: readonly LayerLike[]): string[] {
  return layers.filter((l) => l.type === 'line' && (/^tunnel[_-]/i.test(l.id)
    || (l['source-layer'] === 'transportation' && asksTunnel(l.filter))))
    .map((l) => l.id);
}

/** Whether a filter keeps brunnel = tunnel somewhere (`==` or `in`, legacy or expression); a `!=` does not count. */
function asksTunnel(f: unknown): boolean {
  if (!Array.isArray(f)) return false;
  const [op, ...args] = f;
  const isBrunnel = (x: unknown) => x === 'brunnel' || (Array.isArray(x) && x[0] === 'get' && x[1] === 'brunnel');
  if ((op === '==' || op === 'in' || op === 'match') && args.some(isBrunnel) && JSON.stringify(args).includes('"tunnel"')) return true;
  return op !== '!' && op !== '!=' && op !== '!in' && args.some(asksTunnel);
}

/** A tunnel line's opacity on the terrain from the style's: a share of a plain number (1 when unset), undefined
 *  where it is an expression (left alone). Pure. */
export function fadedOpacity(v: unknown, share = TUNNEL_ON_TERRAIN): number | undefined {
  if (v === undefined || v === null) return share;
  return typeof v === 'number' ? v * share : undefined;
}

const own = new WeakMap<MLMap, Map<string, { was: unknown; set: number }>>();
const watched = new WeakSet<MLMap>();
const terrainWas = new WeakMap<MLMap, boolean>();

/** Fades the tunnel lines while the map has a terrain and gives them back their opacity when it goes; again on each
 *  call (a new style, a new theme) and on each change of the terrain. A layer already faded by us (its opacity the
 *  one we set) is not faded twice; one whose opacity changed since (a new style, a theme's override) starts again. */
export function setTunnelsOnTerrain(m: MLMap) {
  const apply = () => {
    if (!m.getStyle()) return;
    // the layers as MapLibre holds them (not getStyle(): a clip's lift sets the terrain on every frame)
    const layers = m.getLayersOrder().map((id) => { const l = m.getLayer(id)!; return { id, type: l.type as string, filter: l.filter, 'source-layer': l.sourceLayer }; });
    const kept = own.get(m) ?? new Map<string, { was: unknown; set: number }>();
    own.set(m, kept);
    const terrain = !!m.getTerrain();
    for (const id of tunnelLayerIds(layers)) {
      if (!m.getLayer(id)) continue;
      const now = m.getPaintProperty(id, 'line-opacity');
      const k = kept.get(id);
      if (k && now !== k.set) kept.delete(id);
      if (terrain) {
        if (kept.has(id)) continue;
        const to = fadedOpacity(now);
        if (to === undefined) continue;
        kept.set(id, { was: now, set: to });
        m.setPaintProperty(id, 'line-opacity', to);
      } else if (kept.has(id)) {
        m.setPaintProperty(id, 'line-opacity', kept.get(id)!.was as never);
        kept.delete(id);
      }
    }
    // a layer no longer in the style (another theme): forgotten
    for (const id of [...kept.keys()]) if (!m.getLayer(id)) kept.delete(id);
  };
  if (!watched.has(m)) {
    watched.add(m);
    // only when the terrain comes or goes, not on each new exaggeration
    m.on('terrain', () => { const on = !!m.getTerrain(); if (on !== terrainWas.get(m)) { terrainWas.set(m, on); apply(); } });
  }
  terrainWas.set(m, !!m.getTerrain());
  apply();
}
