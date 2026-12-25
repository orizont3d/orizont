// The portal on the map (core/portal.ts): the buildings' layers filtered to the circle (MapLibre's `distance`
// expression on each layer's own filter), the Three layers over the buildings off while it runs (their roofs and
// facades would stand outside the circle), a ring at the circle's edge. On the clip's clock in Play and the export; in
// the app the pointer and the arrow keys move the centre, reduced motion leaves it at the path's middle.
import type { FilterSpecification, GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { prefersReducedMotion } from '../core/motion';
import { PORTAL, onPortal, portalCentre, portalClipNow, type PortalAt, type PortalLook } from '../core/portal';
import { ringAround } from '../core/viewshed-reveal';
import { addSource } from './style-layers';
import type { Place, Theme } from '../core/types';

// Inside the circle the buildings of today stand as 2D
// footprints from the place's own tiles, over the sheet; the 3D layers (and the Three layers over them) are hidden while
// the portal runs.
const FOOT_LAYERS = ['fx:portal-footprints'];
const FOOT_HIDE = ['cladiri-3d', 'cladiri-3d-parts', 'cladiri-3d-ghost', 'cladiri-3d-ghost-edge', 'cladiri-3d-contact', 'three:roofs', 'three:facades', 'three:city'];
// In the 'buildings' mode today's 3D buildings stand inside the circle (their
// layers filtered to it), the Three layers over them off; the 1955 sheet's own layers (map/sheet-life.ts) stand
// OUTSIDE the circle, so a growing circle hands the frame to today.
const BUILD_LAYERS = ['cladiri-3d', 'cladiri-3d-parts', 'cladiri-3d-ghost', 'cladiri-3d-ghost-edge'];
const BUILD_HIDE = ['three:roofs', 'three:facades', 'three:city', 'fx:portal-footprints'];
const OUTSIDE = ['fx:sheet-mass', 'fx:sheet-mass-outline', 'fx:sheet-houses', 'fx:sheet-trees'];
const RING_SRC = 'fx:portal-ring', RING = 'fx:portal-ring', FOOT = 'fx:portal-footprints';
// The footprints of today semi-transparent, the sheet's orchards read through them.
export const FOOT_OPACITY = 0.45;
const own = new WeakMap<MLMap, Map<string, FilterSpecification | undefined>>();
const hidden = new WeakMap<MLMap, Map<string, string>>();
const looks = new WeakMap<MLMap, PortalLook>();
const pointerOf = new WeakMap<MLMap, PortalAt | null>();
const wired = new WeakSet<MLMap>();

function apply(m: MLMap, p: PortalAt | null, colour: string, look: PortalLook, place?: Place, ink?: string) {
  if (!m.getStyle()) return;
  const LAYERS = look.mode === 'buildings' ? BUILD_LAYERS : FOOT_LAYERS, HIDE = look.mode === 'buildings' ? BUILD_HIDE : FOOT_HIDE;
  if (p && place && look.mode !== 'buildings' && !m.getLayer(FOOT) && place.sources.buildings) {
    addSource(m, place, 'buildings');
    const src = Object.keys((m.getStyle()!.sources ?? {})).find((k) => k.endsWith('/buildings')) ?? 'buildings';
    m.addLayer({ id: FOOT, type: 'fill', source: src, 'source-layer': 'buildings', minzoom: 12, paint: { 'fill-color': ink ?? '#2f2a22', 'fill-opacity': FOOT_OPACITY, 'fill-outline-color': ink ?? '#2f2a22' } });
  }
  let base = own.get(m); if (!base) { base = new Map(); own.set(m, base); }
  let hid = hidden.get(m); if (!hid) { hid = new Map(); hidden.set(m, hid); }
  for (const id of LAYERS) {
    if (!m.getLayer(id)) continue;
    if (!base.has(id)) base.set(id, m.getFilter(id) ?? undefined);
    const o = base.get(id);
    if (!p) { m.setFilter(id, o ?? null); base.delete(id); if (id === FOOT) m.setLayoutProperty(id, 'visibility', 'none'); continue; }
    if (id === FOOT) m.setLayoutProperty(id, 'visibility', 'visible');
    const inside = ['<', ['distance', { type: 'Point', coordinates: [p.lng, p.lat] }], p.radius] as unknown as FilterSpecification;
    m.setFilter(id, (o ? ['all', o, inside] : inside) as FilterSpecification);
  }
  for (const id of OUTSIDE) {
    if (!m.getLayer(id)) continue;
    if (!base.has(id)) base.set(id, m.getFilter(id) ?? undefined);
    const o = base.get(id);
    if (!p) { m.setFilter(id, o ?? null); base.delete(id); continue; }
    const outside = ['>=', ['distance', { type: 'Point', coordinates: [p.lng, p.lat] }], p.radius] as unknown as FilterSpecification;
    m.setFilter(id, (o ? ['all', o, outside] : outside) as FilterSpecification);
  }
  for (const id of HIDE) {
    if (!m.getLayer(id)) continue;
    if (p) { if (!hid.has(id)) { hid.set(id, (m.getLayoutProperty(id, 'visibility') as string | undefined) ?? 'visible'); m.setLayoutProperty(id, 'visibility', 'none'); } }
    else if (hid.has(id)) { m.setLayoutProperty(id, 'visibility', hid.get(id) as 'visible' | 'none'); hid.delete(id); }
  }
  const ring = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: p ? ringAround(p.lng, p.lat, p.radius / 1000) : [] } };
  if (!m.getSource(RING_SRC)) m.addSource(RING_SRC, { type: 'geojson', data: ring }); else (m.getSource(RING_SRC) as GeoJSONSource).setData(ring);
  if (!m.getLayer(RING)) m.addLayer({ id: RING, type: 'line', source: RING_SRC, paint: { 'line-color': colour, 'line-width': look.ring, 'line-opacity': look.ringOpacity } });
  else { m.setPaintProperty(RING, 'line-color', colour); m.setPaintProperty(RING, 'line-width', look.ring); m.setPaintProperty(RING, 'line-opacity', p ? look.ringOpacity : 0); }
  m.triggerRepaint();
}

/** The circle the app shows now (the clip's, else the pointer's, else the path's start), for the drawn
 *  paper's window outside Play; null without a portal. */
export function portalNow(m: MLMap): PortalAt | null {
  const lk = looks.get(m); if (!lk?.enabled) return null;
  const clip = portalClipNow();
  return (clip === undefined ? pointerOf.get(m) ?? portalCentre(lk, 0, true) : clip) ?? null;
}

/** The step's look on this map: wired once; the pointer moves the centre when no clip drives it. */
export function setPortal(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).portal;
  looks.set(m, look);
  const colour = theme.palette.accent, ink = theme.palette.ink;
  const put = (q: PortalAt | null, lk: PortalLook) => apply(m, q, colour, lk, place, ink);
  if (!wired.has(m)) {
    wired.add(m);
    onPortal((p) => { const lk = looks.get(m) ?? PORTAL; if (p === undefined) put(lk.enabled ? pointerOf.get(m) ?? portalCentre(lk, 0, true) : null, lk); else put(lk.enabled ? p : null, lk); });
    // The pointer's moves applied once a frame (no clock read: the render paths stay deterministic, N7).
    let queued: PortalAt | null = null, pending = false;
    m.on('mousemove', (e) => {
      const lk = looks.get(m); if (!lk?.enabled || portalClipNow() !== undefined || prefersReducedMotion()) return;
      queued = { lng: e.lngLat.lng, lat: e.lngLat.lat, radius: lk.radius };
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; const lk2 = looks.get(m); if (queued && lk2?.enabled) { pointerOf.set(m, queued); put(queued, lk2); } });
    });
    m.getCanvas().addEventListener('keydown', (e) => {
      const lk = looks.get(m); if (!lk?.enabled || portalClipNow() !== undefined) return;
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!step) return;
      e.preventDefault();
      const at = pointerOf.get(m) ?? portalCentre(lk, 0, true); if (!at) return;
      const p = { lng: at.lng + (step[0] * 50) / (111320 * Math.cos((at.lat * Math.PI) / 180)), lat: at.lat + (step[1] * 50) / 110574, radius: lk.radius }; pointerOf.set(m, p); put(p, lk);
    });
  }
  const clip = portalClipNow();
  if (!look.enabled) { put(null, look); pointerOf.delete(m); return; }
  put(clip === undefined ? pointerOf.get(m) ?? portalCentre(look, 0, true) : clip, look);
}
