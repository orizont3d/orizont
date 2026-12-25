// Fx.markArea outlines the polygons of a
// GeoJSON file (the story's `src`) in a warm, thick line with a soft glow, draws a ring of `ringM` metres round `at`
// (the 300 m of the 3-30-300 rule) and an optional short label at `at`. Map layers on top of the map, added the
// first time a step turns it on, hidden when off. Pure geometry in ringAround (tested).
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import type { Lang, Theme } from '../core/types';

export interface MarkAreaLook { enabled: boolean; src: string; /** Lines given inline, drawn as the outline is. */ lines?: [number, number][][]; at?: [number, number]; ringM?: number; color: string; width: number; label?: Record<Lang, string>; /** A fill under the outline, the ring's width and a solid ring, the label's size. */ fill?: string; fillOpacity?: number; ringWidth?: number; ringSolid?: boolean; /** The ring's own colour (the park's green) and a ribbon on the ground (`ring3d`). */ ringColor?: string; ring3d?: boolean; labelSize?: number; /** A GeoJSON polygon drawn as the ring instead of the circle (the car park's 300 m buffer, E02's own distance). */ zoneSrc?: string; /** The label at its own point beside `at`, its anchor and its offset in ems (screen space, so it keeps clear at every zoom). Defaults: at `at`, centred, [0, -1.6]. */ labelAt?: [number, number]; labelAnchor?: 'center' | 'left' | 'right' | 'top' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'; labelOffset?: [number, number] }
export const MARK_AREA: MarkAreaLook = { enabled: false, src: '', color: '#ffb347', width: 4 };

const AREA = 'fx:mark-area', RING = 'fx:mark-ring', LABEL = 'fx:mark-label', ZONE = 'fx:mark-zone';
const IDS = [`${AREA}-fill`, `${AREA}-glow`, `${AREA}-line`, `${RING}-line`, `${ZONE}-line`, LABEL];

/** A circle of `m` metres round [lng, lat] as a closed ring of `n` points. Pure. */
export function ringAround([lng, lat]: [number, number], m: number, n = 96): [number, number][] {
  const dLat = m / 110574, dLng = m / (111320 * Math.cos((lat * Math.PI) / 180));
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = (2 * Math.PI * i) / n; out.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]); }
  return out;
}

const lookOf = (theme: Theme): MarkAreaLook => ({ ...MARK_AREA, ...(((theme.fx as Record<string, unknown> | undefined)?.markArea ?? {}) as Partial<MarkAreaLook>) });

export function setMarkArea(m: MLMap, theme: Theme, lang: Lang = 'en') {
  const look = lookOf(theme);
  const on = look.enabled && (!!look.src || !!look.lines?.length);
  if (!on) { for (const id of IDS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); return; }
  const ring = look.at && look.ringM && !look.zoneSrc ? { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: ringAround(look.at, look.ringM) } } : null;
  const label = look.at && look.label ? { type: 'Feature' as const, properties: { t: look.label[lang] }, geometry: { type: 'Point' as const, coordinates: look.labelAt ?? look.at } } : null;
  const areaData = look.lines?.length ? { type: 'FeatureCollection' as const, features: look.lines.map((l) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: l } })) } : dataUrl(look.src);
  if (!m.getSource(AREA)) m.addSource(AREA, { type: 'geojson', data: areaData });
  else (m.getSource(AREA) as GeoJSONSource).setData(areaData);
  const ringData = { type: 'FeatureCollection' as const, features: [ring, label].filter(Boolean) as GeoJSON.Feature[] };
  const zoneData = look.zoneSrc ? dataUrl(look.zoneSrc) : { type: 'FeatureCollection' as const, features: [] };
  if (!m.getSource(ZONE)) m.addSource(ZONE, { type: 'geojson', data: zoneData }); else (m.getSource(ZONE) as GeoJSONSource).setData(zoneData);
  // The ring as a ground ribbon seen through the blocks (three/zone-ring-layer.ts), green.
  void setZoneRing(m, look);
  if (!m.getSource(RING)) m.addSource(RING, { type: 'geojson', data: ringData });
  else (m.getSource(RING) as GeoJSONSource).setData(ringData);
  if (!m.getLayer(`${AREA}-fill`)) m.addLayer({ id: `${AREA}-fill`, type: 'fill', source: AREA, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': look.fill ?? look.color, 'fill-opacity': 0 } });
  if (!m.getLayer(`${ZONE}-line`)) m.addLayer({ id: `${ZONE}-line`, type: 'line', source: ZONE, paint: { 'line-color': look.color, 'line-width': 2, 'line-opacity': 0.9 } });
  if (!m.getLayer(`${AREA}-glow`)) {
    m.addLayer({ id: `${AREA}-glow`, type: 'line', source: AREA, paint: { 'line-color': look.color, 'line-width': look.width * 4, 'line-blur': look.width * 3, 'line-opacity': 0.5 } });
    m.addLayer({ id: `${AREA}-line`, type: 'line', source: AREA, layout: { 'line-join': 'round' }, paint: { 'line-color': look.color, 'line-width': look.width } });
    m.addLayer({ id: `${RING}-line`, type: 'line', source: RING, filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': look.color, 'line-width': 2, 'line-dasharray': [2, 2], 'line-opacity': 0.85 } });
    m.addLayer({ id: LABEL, type: 'symbol', source: RING, filter: ['==', ['geometry-type'], 'Point'], layout: { 'text-field': ['get', 't'], 'text-size': 15, 'text-font': ['Noto Sans Regular'], 'text-offset': [0, -1.6], 'text-allow-overlap': true }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#1b1b1b', 'text-halo-width': 1.6 } });
  }
  for (const id of IDS) { if (m.getLayer(id)) { m.setLayoutProperty(id, 'visibility', 'visible'); m.moveLayer(id); } }
  m.setPaintProperty(`${AREA}-line`, 'line-color', look.color); m.setPaintProperty(`${AREA}-glow`, 'line-color', look.color);
  m.setPaintProperty(`${AREA}-line`, 'line-width', look.width); m.setPaintProperty(`${AREA}-glow`, 'line-width', look.width * 4);
  m.setPaintProperty(`${AREA}-fill`, 'fill-color', look.fill ?? look.color); m.setPaintProperty(`${AREA}-fill`, 'fill-opacity', look.fill ? (look.fillOpacity ?? 0.7) : 0);
  m.setPaintProperty(`${RING}-line`, 'line-color', look.color); m.setPaintProperty(`${RING}-line`, 'line-width', look.ringWidth ?? 2);
  m.setPaintProperty(`${RING}-line`, 'line-dasharray', look.ringSolid ? [1, 0] : [2, 2]);
  m.setLayoutProperty(LABEL, 'text-size', look.labelSize ?? 15);
  m.setLayoutProperty(LABEL, 'text-anchor', look.labelAnchor ?? 'center');
  m.setLayoutProperty(LABEL, 'text-offset', look.labelOffset ?? [0, -1.6]);
  m.setPaintProperty(`${ZONE}-line`, 'line-color', look.color); m.setPaintProperty(`${ZONE}-line`, 'line-width', look.ringWidth ?? 2);
  m.setPaintProperty(`${ZONE}-line`, 'line-dasharray', look.ringSolid ? [1, 0] : [2, 2]);
}

let zoneRing: import('../three/zone-ring-layer').ZoneRingLayer | null = null;
async function setZoneRing(m: MLMap, look: MarkAreaLook) {
  const id = 'three:zone-ring';
  if (!look.ring3d) {
    if (m.getLayer(id)) m.removeLayer(id);
    if (m.getLayer(`${ZONE}-line`)) m.setPaintProperty(`${ZONE}-line`, 'line-opacity', 0.9);
    if (m.getLayer(`${RING}-line`)) m.setPaintProperty(`${RING}-line`, 'line-opacity', 0.85);
    return;
  }
  let ring: [number, number][] | null = null;
  if (look.zoneSrc) {
    const gj = await fetch(dataUrl(look.zoneSrc)).then((r) => r.json()).catch(() => null) as GeoJSON.FeatureCollection | null;
    const g = gj?.features[0]?.geometry;
    ring = g?.type === 'Polygon' ? (g.coordinates[0] as [number, number][]) : g?.type === 'MultiPolygon' ? (g.coordinates[0][0] as [number, number][]) : null;
  } else if (look.at && look.ringM) ring = ringAround(look.at, look.ringM);
  if (!ring) return;
  const { ZoneRingLayer } = await import('../three/zone-ring-layer');
  if (!zoneRing || !m.getLayer(id)) { zoneRing = new ZoneRingLayer(); if (m.getLayer(id)) m.removeLayer(id); m.addLayer(zoneRing); }
  zoneRing.set(ring, look.ringColor ?? look.color, (look.ringWidth ?? 2) * 1.5, 0, 0.55);
  // the flat outlines would show in dashes under the blocks: the ribbon replaces them
  for (const l of [`${ZONE}-line`, `${RING}-line`]) if (m.getLayer(l)) m.setPaintProperty(l, 'line-opacity', 0);
}
