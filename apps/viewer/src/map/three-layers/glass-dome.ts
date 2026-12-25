import { type FilterSpecification, type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { discClause, discFilter, discFromFx, discKey, discOf, discWithin, setDisc } from '../../core/disc-clip';
/** map/sheet-window.ts MASK (not imported: that module stays a lazy chunk of its own). */
const MASK = 'fx:sheet-window-mask';

/** The glass dome, while a step's fx.glassDome is on (three/glass-dome-layer.ts). Added once, then only its look
 *  changes; taken away when no step asks for it. Drawn above every other layer. */
const domeOf = new WeakMap<MLMap, import('../../three/glass-dome-layer').GlassDomeLayer>();
export async function setGlassDome(m: MLMap, theme: Theme) {
  const fx = fxOf(theme);
  const look = { ...fx.glassDome, hemi: [fx.light.hemiSky, fx.light.hemiGround] as [string, string] };
  const has = domeOf.get(m);
  const disc = discFromFx(fx);
  setDisc(m, disc);
  clipToDisc(m, disc);
  if (!look.enabled) { if (has && m.getLayer('three:glass-dome')) m.removeLayer('three:glass-dome'); domeOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:glass-dome')) m.addLayer(has); return; }
  const { GlassDomeLayer } = await import('../../three/glass-dome-layer');
  if (domeOf.get(m) || !m.getStyle()) return;
  const layer = new GlassDomeLayer(look);
  m.addLayer(layer);
  domeOf.set(m, layer);
}

const idleHooked = new WeakSet<MLMap>();
const base = new WeakMap<MLMap, { key: string; filters: Map<string, FilterSpecification | undefined> }>();
function clipToDisc(m: MLMap, disc: { centre: [number, number]; radius: number } | null) {
  if (!m.getStyle()) return;
  let b = base.get(m);
  const key = discKey(disc);
  if (b && b.key !== key) { for (const [id, f] of b.filters) if (m.getLayer(id)) m.setFilter(id, f ?? null); base.delete(m); b = undefined; }
  if (!disc) return;
  if (!b) { b = { key, filters: new Map() }; base.set(m, b); }
  // Every call (cheap): a layer the style made again since, or one added after, gets the clause; one that has it is left.
  // A layer drawn above fx.sheetWindow's mask (added after it, before the labels: the cycle lanes, the zebras' and the
  // halos' kind) is not covered by it: it takes the disc too, a line only when wholly inside (`within`).
  const near = discFilter(disc), whole = discWithin(disc);
  const layers = m.getStyle()!.layers, maskAt = layers.findIndex((l) => l.id === MASK);
  layers.forEach((l, i) => {
    const clause = discClause(l, maskAt >= 0 && i > maskAt);
    if (!clause) return;
    const own = m.getFilter(l.id) ?? undefined;
    const text = JSON.stringify(own ?? null);
    if (text.includes('"distance"') || (clause === 'within' && text.includes(JSON.stringify(whole[1])))) return;
    if (!b!.filters.has(l.id)) b!.filters.set(l.id, own);
    const inside = (clause === 'within' ? whole : near) as unknown as FilterSpecification;
    m.setFilter(l.id, (own ? ['all', own, inside] : inside) as FilterSpecification);
  });
  // The layers the step adds after the globe (later in the chain) are caught once the map rests.
  if (!idleHooked.has(m)) { idleHooked.add(m); m.once('idle', () => { idleHooked.delete(m); const d = discOf(m); if (d && base.get(m)?.key === discKey(d)) clipToDisc(m, d); }); }
}
