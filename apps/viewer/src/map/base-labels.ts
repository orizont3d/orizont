// The map's side of core/base-labels.ts: the base map's symbol layers (everything not the app's own `od:` / `fx:` layers) take the step's share
// of their own text and icon opacity; their own values back when the step has none.
import type { Map as MLMap } from 'maplibre-gl';
import { onBaseHide, onBaseLabels } from '../core/base-labels';
import { labelIconOf } from './place-labels';

// the app's own data layers (`od:`) stay; the base map's and the place's label layers (`fx:suburb`, `fx:subunit`, landmarks...) step back
const own = (id: string) => id.startsWith('od:');
export function wireBaseLabels(m: MLMap) {
  const saved = new Map<string, { text: unknown; icon: unknown }>();
  /** What this module last left on each layer (as JSON), to tell its own values from the theme's. */
  const set = new Map<string, { text: string | undefined; icon: string | undefined }>();
  // Applied again whenever the style changes, so a label layer never shows at its full default
  let last: number | null = null, hide: string[] = [];
  const apply = () => {
    const style = m.getStyle();
    if (!style) return;
    const v = last;
    for (const l of style.layers) {
      if (l.type !== 'symbol' || own(l.id)) continue;
      // A layer's own value is what stands on it when it is not this module's doing. The first style event comes
      // before the theme's overrides (MapView: `styledata`, then `style.load`), so the value met first was the bare
      // style's, and a step without a share put it back over the theme's (labels a theme hides showed again). Now a
      // value this module did not set is taken as the layer's own, whenever it changes.
      const curT = m.getPaintProperty(l.id, 'text-opacity'), curI = m.getPaintProperty(l.id, 'icon-opacity'), mine = set.get(l.id);
      if (!saved.has(l.id)) saved.set(l.id, { text: curT, icon: curI });
      else if (mine) { const k = saved.get(l.id)!; if (JSON.stringify(curT) !== mine.text) k.text = curT; if (JSON.stringify(curI) !== mine.icon) k.icon = curI; }
      // the place's name layers take their box from the theme of NOW, not from the first value met (a quiet theme has no box)
      const kept = saved.get(l.id)!, themeIcon = labelIconOf(l.id), o = themeIcon === undefined ? kept : { text: kept.text, icon: themeIcon };
      const scaled = (base: unknown) => (v === null ? base : typeof base === 'number' ? base * v : v);
      // the names the step hides: a `case` on the label's name over a plain number (a zoom curve cannot sit inside a `case`, so it takes the step's share)
      const named = (x: unknown) => { if (!hide.length) return x; const n = typeof x === 'number' ? x : v ?? 1; return ['case', ['in', ['coalesce', ['get', 'name'], ''], ['literal', hide]], 0, n]; };
      const t = named(scaled(o.text) ?? 1) ?? undefined, i = named(scaled(o.icon) ?? 1) ?? undefined;
      if (JSON.stringify(m.getPaintProperty(l.id, 'text-opacity')) !== JSON.stringify(t)) { m.setPaintProperty(l.id, 'text-opacity-transition' as never, { duration: 0, delay: 0 } as never); m.setPaintProperty(l.id, 'icon-opacity-transition' as never, { duration: 0, delay: 0 } as never); m.setPaintProperty(l.id, 'text-opacity', t as never); }   // No 300 ms slide from the default (the flash)
      if (JSON.stringify(m.getPaintProperty(l.id, 'icon-opacity')) !== JSON.stringify(i)) m.setPaintProperty(l.id, 'icon-opacity', i as never);
      set.set(l.id, { text: JSON.stringify(m.getPaintProperty(l.id, 'text-opacity')), icon: JSON.stringify(m.getPaintProperty(l.id, 'icon-opacity')) });
    }
  };
  onBaseLabels((v) => { last = v; apply(); });
  onBaseHide((names) => { hide = names; apply(); });
  m.on('styledata', apply);
}
