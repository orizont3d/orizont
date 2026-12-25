import { useEffect, type RefObject as Ref } from 'react';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import type { ZoneDraw } from '../core/video-timeline/zone-draw-at';
import { dataUrl } from '@orizont3d/data/data';
import { onStyle } from './style-layers';

// The outside of the zone desaturated and a little soft, the inside in full color; no fog, no outline. One filter
// string for both paths: Play draws it with a DOM layer over the map (backdrop-filter, clip-path evenodd on the zone
// projected every render), the export composes the same mask on the frame (applyZoneMask). The modules' labels stay
// readable.
export const MASK_FILTER = 'grayscale(0.85) brightness(1.1) contrast(0.9) blur(1px)';
let mask: { m: MLMap; ring: [number, number][]; k: number } | null = null;
/** The zone's outline on a canvas of w x h px drawn from the map (the export's frame). */
/** 17:15: the feather of the mask's edge, px at 1080 (the same in Play and the export). */
export const MASK_FEATHER = 36;
function zonePath(w: number, h: number): Path2D | null {
  if (!mask || mask.k <= 0.002) return null;
  const c = mask.m.getCanvas(), sx = w / (c.clientWidth || w), sy = h / (c.clientHeight || h);
  const p = new Path2D();
  mask.ring.forEach(([lng, lat], i) => { const q = mask!.m.project([lng, lat]); if (i) p.lineTo(q.x * sx, q.y * sy); else p.moveTo(q.x * sx, q.y * sy); });
  p.closePath();
  return p;
}
let maskCv: OffscreenCanvas | null = null, fltCv: OffscreenCanvas | null = null;
/** The export: the frame's outside filtered, with a soft edge: the mask (opaque outside, the zone cut out through a
 *  blur) applied to a filtered copy of the map with destination-in, then laid over the frame. */
export function applyZoneMask(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, map: CanvasImageSource, w: number, h: number) {
  const p = zonePath(w, h);
  if (!p) return;
  if (!maskCv || maskCv.width !== w || maskCv.height !== h) { maskCv = new OffscreenCanvas(w, h); fltCv = new OffscreenCanvas(w, h); }
  const mg = maskCv.getContext('2d')!, fg = fltCv!.getContext('2d')!;
  mg.globalCompositeOperation = 'source-over'; mg.filter = 'none'; mg.clearRect(0, 0, w, h); mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
  mg.globalCompositeOperation = 'destination-out'; mg.filter = `blur(${(MASK_FEATHER * h) / 1080 / 2}px)`; mg.fill(p); mg.filter = 'none';
  fg.globalCompositeOperation = 'source-over'; fg.clearRect(0, 0, w, h); fg.filter = MASK_FILTER; fg.drawImage(map, 0, 0, w, h); fg.filter = 'none';
  fg.globalCompositeOperation = 'destination-in'; fg.drawImage(maskCv, 0, 0); fg.globalCompositeOperation = 'source-over';
  g.save(); g.globalAlpha = mask!.k; g.drawImage(fltCv!, 0, 0); g.restore();
}

type Sink = (z: ZoneDraw | null) => void;
const sinks = new Set<Sink>();
let last: ZoneDraw | null = null;
export function pushZoneDraw(z: ZoneDraw | null) {
  if (z === last || (z && last && z.zone === last.zone && Math.abs(z.k - last.k) < 0.004 && Math.abs((z.ortho ?? 1) - (last.ortho ?? 1)) < 0.004 && JSON.stringify(z.iso) === JSON.stringify(last.iso))) return;
  last = z;
  for (const s of sinks) s(z);
}

const SRC = 'fx:zone-ring', CASING = 'fx:zone-ring-casing', LINE = 'fx:zone-ring';
// A park boundary, as on Kompass / swisstopo maps: a thin brick dash-dot line and a faint fill inside, in the
// overview's accent; it fades in (0.4 s), it is not drawn along. 15:26: sepia, not brick: the brick fought the red
// marks.
const ZONE = '#5c4a3a';

export function useZoneDraw(map: Ref<MLMap | null>, place: Place) {
  const url = (place.sources as Record<string, { url?: string } | undefined>)['tour-zones-outline']?.url;
  useEffect(() => {
    const m = map.current;
    if (!m || !url) return;
    let gone = false;
    let rings: Record<string, [number, number][]> = {};
    let veils: Record<string, { type: 'Feature'; properties: { part: string }; geometry: unknown }[]> = {};
    // 16:14: the isochrone step: the bands fade in on a clean map, then the trails, areas and roads come back.
    const REST = /^(trasee-tur|tur-galben|arii-|limite-admin|drumuri-moto|semne-tur|locuri-tur|activitati|partii)/;
    const base = new Map<string, unknown>();
    const OP: Record<string, string[]> = { line: ['line-opacity'], fill: ['fill-opacity'], symbol: ['text-opacity', 'icon-opacity'], circle: ['circle-opacity', 'circle-stroke-opacity'] };
    let restWas = 1;
    const fadeRest = (r: number) => {
      if (Math.abs(r - restWas) < 0.002) return;
      restWas = r;
      for (const l of m.getStyle()?.layers ?? []) {
        if (!REST.test(l.id)) continue;
        for (const prop of OP[l.type] ?? []) {
          const key = `${l.id}|${prop}`;
          if (!base.has(key)) base.set(key, m.getPaintProperty(l.id, prop as never) ?? 1);
          const b0 = base.get(key);
          m.setPaintProperty(l.id, prop as never, (typeof b0 === 'number' ? b0 * r : r >= 0.999 ? b0 : ['*', r, b0]) as never);
        }
      }
    };
    const applyIso = (z: ZoneDraw | null) => {
      const iso = z?.iso;
      // 17:27: see-through bands, the nearest the strongest
      const OP = [0.35, 0.28, 0.22, 0.16]; // 17:45: more see-through
      for (const b of [0, 1, 2, 3]) if (m.getLayer(`izocrone-arie-${b}`)) m.setPaintProperty(`izocrone-arie-${b}`, 'fill-opacity', iso ? OP[b] * iso.bands[b] : OP[b]);
      fadeRest(iso ? iso.rest : 1);
    };
    const apply = (z: ZoneDraw | null) => {
      if (!gone) applyIso(z);
      if (gone || !m.getLayer(LINE)) return;
      const ring = z ? rings[z.zone] : undefined;
      // 15:29: a spotlight: the world outside the zone under a cream veil, the zone's own edge a thin sepia line.
      // 15:39: a white-cream fog outside the zone with a soft edge: three rings (the zone grown by 0, 300, 700 m)
      // whose veils add up to 20, 40 and 58 %; the zone itself clear, its edge a sepia line.
      (m.getSource(SRC) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: ring && z!.k > 0 ? [...(veils[z!.zone] ?? []), { type: 'Feature', properties: { part: 'edge' }, geometry: { type: 'LineString', coordinates: ring } }] as never : [] });
      // 15:57: the names on the edge of the spotlight must read: the fog sits under the modules' symbol layers.
      const firstSym = m.getStyle().layers.find((l) => l.id.startsWith('od:') && l.type === 'symbol')?.id;
      if (firstSym && m.getLayer(CASING)) { const ids = m.getStyle().layers.map((l) => l.id); if (ids.indexOf(CASING) > ids.indexOf(firstSym)) { m.moveLayer(CASING, firstSym); m.moveLayer(LINE, firstSym); } }
      // The orthophoto's window on the step (only where the step names one): its opacity on the clip's clock.
      if (m.getLayer('od:ortofoto-lin')) m.setPaintProperty('od:ortofoto-lin', 'raster-opacity', z?.ortho ?? 1);
      mask = z && ring && z.k > 0 ? { m, ring, k: z.k } : null;
      paint();
      // 16:00: the fog rings and the outline off (the mask does the spotlight)
      if (z && ring) { m.setPaintProperty(CASING, 'fill-opacity', 0); m.setPaintProperty(LINE, 'line-opacity', 0); }
    };
    // 19:52: the mask was a DOM layer whose mask-image (an SVG made each frame) Chrome had to decode again on every
    // frame of a move, so it dropped out until the camera stopped. Now Play draws it as the export does
    // (applyZoneMask: the map's frame filtered outside the zone through a feathered mask) on a canvas over the map, on
    // every render, in the same task as the map's frame.
    const el = document.createElement('canvas');
    el.className = 'od-zone-mask';
    Object.assign(el.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '1' } as Partial<CSSStyleDeclaration>);
    m.getCanvasContainer().appendChild(el);
    const paint = () => {
      const c = m.getCanvas(), w = c.width, h = c.height;
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      const g = el.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, w, h);
      if (!mask || mask.k <= 0.002) return;
      applyZoneMask(g, c, w, h);
    };
    m.on('render', paint);
    const ensure = () => {
      if (!m.isStyleLoaded() || m.getSource(SRC)) return;
      m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      // 15:04: only a band inside the edge, fading inward, the inside clean (the rings are clockwise, so the inside is
      // on the line's right: a positive offset).
      m.addLayer({ id: CASING, type: 'fill', source: SRC, filter: ['in', ['get', 'part'], ['literal', ['v0', 'v300', 'v700']]], paint: { 'fill-color': '#fdfbf6', 'fill-opacity': ['match', ['get', 'part'], 'v0', 0.3, 'v300', 0.36, 'v700', 0.44, 0] as never } });
      m.addLayer({ id: LINE, type: 'line', source: SRC, filter: ['==', ['get', 'part'], 'edge'], layout: { 'line-join': 'round' }, paint: { 'line-color': ZONE, 'line-width': 1.5 } });
      apply(last);
    };
    // The file missing from the data folder (check-data lists it) came back as the dev server's page; now a missing
    // file is said once and nothing is drawn (null over wrong)
    void fetch(dataUrl(url)).then((r) => { if (!r.ok || (r.headers.get('content-type') ?? '').startsWith('text/html')) throw new Error(`data unavailable: ${dataUrl(url)} (${r.status})`); return r.json(); }).then((fc: { features: { properties: { id: string; kind?: string }; geometry: { type: string; coordinates: [number, number][][] } }[] }) => {
      rings = Object.fromEntries(fc.features.filter((f) => f.properties.kind === 'zone' && f.geometry.type === 'Polygon').map((f) => [f.properties.id, f.geometry.coordinates[0]]));
      // 17:15: the mask's own rounded rings (closed 400 m + Chaikin), where the data has them
      for (const f of fc.features) if (f.properties.kind === 'mask' && f.geometry.type === 'Polygon') rings[f.properties.id] = f.geometry.coordinates[0];
      veils = {};
      for (const f of fc.features as unknown as { properties: { id: string; kind?: string; part?: string }; geometry: unknown }[]) if (f.properties.kind === 'veil') (veils[f.properties.id] ??= []).push({ type: 'Feature', properties: { part: f.properties.part ?? 'v0' }, geometry: f.geometry });
      apply(last);
    }).catch((e: unknown) => console.error(e instanceof Error ? e.message : e));
    const undo = onStyle(m, ensure, true);
    sinks.add(apply);
    return () => {
      gone = true; undo(); sinks.delete(apply); m.off('render', paint); el.remove(); mask = null;
      for (const id of [LINE, CASING]) if (m.getLayer(id)) m.removeLayer(id);
      if (m.getSource(SRC)) m.removeSource(SRC);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, place.id]);
}
