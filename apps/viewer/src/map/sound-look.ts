// The sound frame (core/sound-clip.ts) on the map: the official layer's indicator (Ln / Lzsn) and its
// loud bands set apart, the streets filtered (the quieter roads, the sweep down the ramp) or set apart (the others
// dimmed), the agreement's categories one at a time, and the split view. The modules' own filters and opacities come
// back when the frame ends.
//
// The split view: each side is a pair of small custom layers around the module's layers that turn the GL scissor test
// on and off, so the streets layer draws only left of the line and the official bands only right of it. MapLibre
// itself never touches the scissor (only its debug drawing does), and the layers in between are plain lines and
// translucent fills (both in the translucent pass). Not with 3D terrain on (the layers are then drawn into tile
// textures): the frame then shows both, unsplit.
import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { onSound, onSplitHand, QUIET_CLASSES, splitShown, type SoundFrame } from '../core/sound-clip';
import { ESTIMATE_RAMP } from '../core/sound-legend';

const OFFICIAL = 'od:zgomot-oficial', STREETS = ['od:zgomot-halo', 'od:zgomot'], VOLUME = 'three:noise-volume';
/** The split's left half: our bands and the streets, wrapped together. */
const LEFT = ['od:zgomot-benzi', ...STREETS];
/** The quiet streets' colour on their step: the legend's own swatch (ui/sound-legend-draw.ts, ESTIMATE_RAMP[0]). */
const QUIET_COLOUR = ESTIMATE_RAMP[0][1];
const AGREE = ['od:zgomot-acord', 'od:zgomot-acord-oficial', 'od:zgomot-acord-noi'];

/** A layer that turns the scissor on for a share of the width (left of the line, or right of it), or off. */
class Scissor implements CustomLayerInterface {
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  readonly id: string;
  private side: 'left' | 'right' | 'off';
  private at: () => number | null;
  constructor(id: string, side: 'left' | 'right' | 'off', at: () => number | null) { this.id = id; this.side = side; this.at = at; }
  render(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    const x = this.at();
    if (this.side === 'off' || x === null) { gl.disable(gl.SCISSOR_TEST); return; }
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, cut = Math.round(w * x);
    gl.enable(gl.SCISSOR_TEST);
    if (this.side === 'left') gl.scissor(0, 0, cut, h); else gl.scissor(cut, 0, w - cut, h);
  }
  /** Owns no GPU object; the one state it changes is let go when it leaves, so a split taken away halfway (its "off"
   *  partner gone first) never leaves the rest of the map cut. */
  onRemove(_m: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { gl.disable(gl.SCISSOR_TEST); }
}

/** The layer drawn just after `id` in the style (the next one's id), or undefined when it is the last. */
function after(m: MLMap, id: string): string | undefined {
  const ids = m.getStyle()?.layers?.map((l) => l.id) ?? [];
  return ids[ids.indexOf(id) + 1];
}

export function wireSound(m: MLMap) {
  const own = new Map<string, unknown>();
  const ownPaint = new Map<string, unknown>();
  // `apply` runs on every `styledata`, and each setFilter / setPaintProperty
  // fires `styledata` again: the same values were set 60 times a second and the map never rested. A value is set only
  // when it differs from the one this look set last on that layer (forgotten when the layer goes away).
  const lastSet = new Map<string, string>();
  const setFilter = (id: string, f: unknown) => { const k = `${id}|filter`, v = JSON.stringify(f ?? null); if (lastSet.get(k) === v) return; lastSet.set(k, v); m.setFilter(id, f as never); };
  const setPaint = (id: string, prop: string, value: unknown) => { const k = `${id}|${prop}`, v = JSON.stringify(value ?? null); if (lastSet.get(k) === v) return; lastSet.set(k, v); m.setPaintProperty(id, prop as never, value as never); };
  let last: SoundFrame | null = null;
  const keep = (id: string) => { if (!own.has(id)) own.set(id, m.getFilter(id)); return own.get(id) ?? null; };
  const keepPaint = (id: string, prop: 'fill-opacity' | 'line-opacity' | 'line-color' | 'line-width') => { const k = `${id}|${prop}`; if (!ownPaint.has(k)) ownPaint.set(k, m.getPaintProperty(id, prop)); return ownPaint.get(k); };
  const splitX = () => splitShown(last);
  const removeSplit = () => { for (const id of ['split:est-on', 'split:est-off', 'split:off-on', 'split:off-off', 'split:vol-on', 'split:vol-off']) if (m.getLayer(id)) m.removeLayer(id); };
  const splitWraps = () => {
    const ids = m.getStyle()?.layers?.map((l) => l.id) ?? [];
    const at = (id: string) => ids.indexOf(id);
    const streets = LEFT.filter((id) => at(id) >= 0).map(at);
    if (!streets.length || at(OFFICIAL) < 0 || at('split:est-on') < 0) return false;
    return at('split:off-on') === at(OFFICIAL) - 1 && at('split:off-off') === at(OFFICIAL) + 1
      && at('split:est-on') < Math.min(...streets) && at('split:est-off') > Math.max(...streets)
      && !(at(OFFICIAL) > at('split:est-on') && at(OFFICIAL) < at('split:est-off'))
      && (at(VOLUME) < 0 || (at('split:vol-on') === at(VOLUME) - 1 && at('split:vol-off') === at(VOLUME) + 1));
  };
  const placeSplit = () => {
    const first = LEFT.find((id) => m.getLayer(id)), lastStreet = [...LEFT].reverse().find((id) => m.getLayer(id));
    if (!first || !lastStreet || !m.getLayer(OFFICIAL) || m.getTerrain()) { removeSplit(); return; }
    removeSplit();
    m.addLayer(new Scissor('split:est-on', 'left', splitX), first);
    m.addLayer(new Scissor('split:est-off', 'off', splitX), after(m, lastStreet));
    m.addLayer(new Scissor('split:off-on', 'right', splitX), OFFICIAL);
    m.addLayer(new Scissor('split:off-off', 'off', splitX), after(m, OFFICIAL));
    // The sea of sound's haze on the left only.
    if (m.getLayer(VOLUME)) { m.addLayer(new Scissor('split:vol-on', 'left', splitX), VOLUME); m.addLayer(new Scissor('split:vol-off', 'off', splitX), after(m, VOLUME)); }
  };
  const apply = (r: SoundFrame | null) => {
    if (!m.getStyle()) return;
    // The official bands under the 3D
    // buildings, never over them.
    // The coloured streets and their glow under the 3D
    // buildings and the landmark maquettes too, so a street never reads as crossing a building (seen faintly through
    // the see-through volumes, never over them).
    {
      const ids = () => m.getStyle()?.layers?.map((l) => l.id) ?? [];
      const solids = ['three:volumes', 'three:maquettes'].map((id) => ids().indexOf(id)).filter((i) => i >= 0);
      if (solids.length) {
        const first = ids()[Math.min(...solids)];
        for (const id of [OFFICIAL, ...LEFT]) { const now = ids(); if (now.indexOf(id) > now.indexOf(first)) m.moveLayer(id, first); }
      }
    }
    if (m.getLayer(OFFICIAL)) {
      // The bands under 50 dB are not on the legend (its first band is 50-55): never drawn.
      setFilter(OFFICIAL, (r?.official ? ['all', ['==', ['get', 'period'], r.official], ['>=', ['get', 'db'], 50]] : keep(OFFICIAL)) as never);
      const base = keepPaint(OFFICIAL, 'fill-opacity') as number;
      setPaint(OFFICIAL, 'fill-opacity', (r?.officialMin != null ? ['case', ['>=', ['to-number', ['get', 'db']], r.officialMin], base, (typeof base === 'number' ? base : 0.55) * 0.25] : base) as never);
    }
    for (const id of STREETS) {
      if (!m.getLayer(id)) continue;
      const parts: unknown[] = [];
      if (r?.quietBelow != null) parts.push(['<', ['get', 'db'], r.quietBelow], ['in', ['get', 'cls'], ['literal', QUIET_CLASSES]]);
      if (r?.sweepMin != null) parts.push(['>=', ['get', 'db'], r.sweepMin]);
      setFilter(id, (parts.length ? ['all', ...parts] : keep(id)) as never);
      const base = keepPaint(id, 'line-opacity');
      const e = r?.emph;
      if (e) {
        const conds: unknown[] = [];
        if (e.min != null) conds.push(['>=', ['get', 'db'], e.min]);
        if (e.below != null) conds.push(['all', ['<', ['get', 'db'], e.below], ['in', ['get', 'cls'], ['literal', QUIET_CLASSES]]]);
        if (e.rail) conds.push(['==', ['get', 'cls'], 'rail']);
        const b = typeof base === 'number' ? base : 0.9;
        setPaint(id, 'line-opacity', ['case', ['any', ...conds], b, b * e.dim] as never);
      } else setPaint(id, 'line-opacity', base as never);
      // On the quiet streets' step they are drawn in
      // the legend's own colour, wider and solid, so the eye finds them; the louder ones are filtered out above.
      const quiet = r?.quietBelow != null;
      setPaint(id, 'line-color', (quiet ? QUIET_COLOUR : keepPaint(id, 'line-color')) as never);
      const w = keepPaint(id, 'line-width');
      setPaint(id, 'line-width', (quiet ? (id === 'od:zgomot' ? ['interpolate', ['linear'], ['zoom'], 12, 1.2, 14, 2.4, 17, 4] : ['interpolate', ['linear'], ['zoom'], 12, 4, 14, 9, 17, 18]) : w) as never);
      if (quiet) setPaint(id, 'line-opacity', (id === 'od:zgomot' ? 1 : 0.45) as never);
    }
    for (const id of AGREE) {
      if (!m.getLayer(id)) continue;
      const mine = keep(id);
      setFilter(id, (r?.agree ? ['all', mine ?? true, ['in', ['get', 'cat'], ['literal', r.agree]]] : mine) as never);
    }
    // A step that changes its modules adds their layers
    // again, elsewhere in the style, and the scissor layers no longer wrap them; placed again whenever they do not.
    if (r?.split != null) { if (!splitWraps()) placeSplit(); } else removeSplit();
    m.triggerRepaint();
  };
  onSound((r) => { last = r; apply(r); });
  onSplitHand(() => m.triggerRepaint());
  // a module's layers come back on a style change: the frame again
  // (only a layer that went away forgets its own filter and paint: our own setFilter fires styledata too, and reading
  // the filter back then would take the frame's filter for the module's)
  m.on('styledata', () => {
    for (const id of [...own.keys()]) if (!m.getLayer(id)) own.delete(id);
    for (const k of [...ownPaint.keys()]) if (!m.getLayer(k.split('|')[0])) ownPaint.delete(k);
    for (const k of [...lastSet.keys()]) if (!m.getLayer(k.split('|')[0])) lastSet.delete(k);
    if (m.getLayer('split:est-on') && !m.getLayer(OFFICIAL)) removeSplit();
    apply(last);
  });
}
