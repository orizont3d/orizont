// The map's side of core/outline-in.ts: the place outline's layers take the share of their own line opacity; their own values back after.
import type { Map as MLMap } from 'maplibre-gl';
import { onOutline } from '../core/outline-in';

const isOutline = (id: string) => id === 'fx:outline' || id === 'fx:outline-glow' || id === 'fx:mask-line' || id.startsWith('fx:inner-glow-');
export function wireOutline(m: MLMap) {
  const saved = new Map<string, unknown>();
  let last: number | null = null;
  const apply = () => {
    const style = m.getStyle();
    if (!style) return;
    for (const l of style.layers) {
      if (l.type !== 'line' || !isOutline(l.id)) continue;
      if (!saved.has(l.id)) saved.set(l.id, m.getPaintProperty(l.id, 'line-opacity'));
      // no paint transition: each frame sets the next value, and MapLibre's default 300 ms transition restarted every frame lagged the fade by seconds
      m.setPaintProperty(l.id, 'line-opacity-transition' as never, { duration: 0, delay: 0 } as never);
      const base = saved.get(l.id), want = last === null ? base : typeof base === 'number' ? base * last : last;
      if (JSON.stringify(m.getPaintProperty(l.id, 'line-opacity')) !== JSON.stringify(want)) m.setPaintProperty(l.id, 'line-opacity', want as never);
    }
  };
  onOutline((v) => { last = v; apply(); });
  m.on('styledata', apply);
}
