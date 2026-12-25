// ?fxdebug=1: the story layers' numbers, live, in a corner: the step's second, the wind layer's (re)starts and mode,
// and each fx layer's presence, visibility and order. Read-only; never in a clip (the export draws its own canvas).
import { useEffect, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { dbg } from '../map/windgl-layer';
import { skyDbg } from '../map/sky-image-layer';
import { dpDbg } from '../map/distorted-pixels-layer';
import { marksDbg } from '../map/story-marks';
import { stepSecondNow } from '../map/node-click';

const IDS = ['fx:windgl', 'fx:story-cline', 'fx:story-cplace', 'fx:story-ctraj', 'fx:sky-sparkle', 'fx:distorted-pixels'];
export function FxDebug({ map, hidden = false }: { map: MLMap | null | undefined; hidden?: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = window.setInterval(() => tick((n) => n + 1), 250); return () => window.clearInterval(t); }, []);
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!map) return;
      const order = (map as unknown as { getLayersOrder?: () => string[] }).getLayersOrder?.() ?? [];
      const fxLayers = order.filter((id) => id.startsWith('fx:') || id === 'water' || id === 'background').map((id) => ({ id, at: order.indexOf(id), vis: map.getLayoutProperty(id, 'visibility') ?? 'visible' }));
      // what the map really drew on screen (not only what the source holds): rendered features per layer, the source's state
      const drawn = (id: string) => { try { return map.getLayer(id) ? map.queryRenderedFeatures({ layers: [id] }).length : -1; } catch { return -2; } };
      const key = (map.getStyle().sources ? Object.keys(map.getStyle().sources).find((k) => k.endsWith('/story-fx')) : undefined) ?? '';
      const rendered = { water: drawn('water'), d25city: drawn('fx:d25-city'), d25world: drawn('fx:d25-world'), d25traj: drawn('fx:d25-traj'), d25labels: drawn('fx:d25-labels'), cline: drawn('fx:story-cline'), cworld: drawn('fx:story-cworld'), worldLines: drawn('fx:world-lines'), labels: drawn('fx:story-cfestlab'), traj: drawn('fx:story-ctraj'), storySourceLoaded: key ? map.isSourceLoaded(key) : null };
      const body = { label: 'fx', u: stepSecondNow(), zoom: map.getZoom(), center: map.getCenter().toArray(), proj: (map.getProjection?.() as { type?: string } | undefined)?.type, wind: { ...dbg }, blocks: { ...dpDbg }, image: { ...skyDbg }, marks: { ...marksDbg }, rendered, layers: fxLayers, url: location.search };
      void fetch('/__od-debug', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
    }, 1000);
    return () => window.clearInterval(t);
  }, [map]);
  if (!map || hidden) return null;
  const order = (map as unknown as { getLayersOrder?: () => string[] }).getLayersOrder?.() ?? [];
  const u = stepSecondNow();
  const rows = [
    `step s ${u === null ? 'null' : u.toFixed(2)} · proj ${(map.getProjection?.() as { type?: string } | undefined)?.type ?? '?'} · zoom ${map.getZoom().toFixed(2)}`,
    `wind: inits ${dbg.inits} · frames ${dbg.frames} · mode ${dbg.mode} · grid ${dbg.grid} · frozen ${dbg.frozen}`,
    `blocks: prog ${dpDbg.prog} · prev ${dpDbg.prev} · img ${dpDbg.img} · ready ${dpDbg.ready} · share ${dpDbg.share.toFixed(2)} · u ${dpDbg.u?.toFixed(2) ?? 'null'} · drawn ${dpDbg.drawn}${dpDbg.error ? ' · ' + dpDbg.error : ''}`,
    `marks (set ${marksDbg.sets}x): ${Object.entries(marksDbg.kinds).map(([k, n]) => `${k} ${n}`).join(' · ') || 'none'}`,
    `image: ${skyDbg.file.split('/').pop()} · source ${skyDbg.source} · loaded ${skyDbg.loaded} · own ${skyDbg.own} · on ${skyDbg.vis}`,
    ...IDS.map((id) => map.getLayer(id) ? `${id}: #${order.indexOf(id)}/${order.length} · ${map.getLayoutProperty(id, 'visibility') ?? 'visible'}` : `${id}: none`),
  ];
  return <pre style={{ position: 'fixed', left: 8, bottom: 8, zIndex: 9999, margin: 0, padding: '6px 8px', background: 'rgba(0,0,0,0.75)', color: '#d8dde6', font: '12px/1.35 monospace', pointerEvents: 'none' }}>{rows.join('\n')}</pre>;
}
