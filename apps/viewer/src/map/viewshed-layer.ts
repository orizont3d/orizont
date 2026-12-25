// The live viewshed on the map (N9): asks the worker for the two tones from a point, drapes the PNG on the relief as an
// image source under the Sight module's own layers, marks the viewpoint with its name and the km2 seen, and puts
// everything back after a style reload. One instance per map.
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { fxOf } from '../core/fx';
import type { ViewshedJob, ViewshedReply } from './viewshed-worker';

export interface ViewshedSpot {
  lng: number; lat: number;
  /** Eye height above the ground, m. */
  eye: number;
  /** The name shown at the point (a viewpoint's name, or "chosen point"). */
  label: string;
  /** The place's Terrarium tile template. */
  tiles: string;
}

export interface ViewshedInfo {
  spot: ViewshedSpot;
  /** null while the worker computes. */
  km2: number | null;
  share: number | null;
  /** Cell size of the terrain used, m. */
  mpp: number | null;
  ms: number | null;
  /** Tiles that did not load (treated as sea level). */
  missing: number;
  error?: string;
}

const SRC = 'fx:viewshed', SPOT = 'fx:viewshed-spot', LABEL = 'fx:viewshed-spot-label';

export class LiveViewshed {
  private worker: Worker | null = null;
  private id = 0;
  private url: string | null = null;
  private last: { reply: Extract<ViewshedReply, { ok: true }>; spot: ViewshedSpot; theme: Theme } | null = null;
  private spot: ViewshedSpot | null = null;
  private theme: Theme | null = null;
  private m: MLMap;
  private onInfo: (info: ViewshedInfo | null) => void;

  constructor(m: MLMap, onInfo: (info: ViewshedInfo | null) => void) { this.m = m; this.onInfo = onInfo; }

  /** Looks from `spot` with the theme's colours; the previous drape stays until the new one arrives. */
  request(spot: ViewshedSpot, theme: Theme) {
    this.spot = spot; this.theme = theme;
    const look = fxOf(theme).viewshed;
    const id = ++this.id;
    this.onInfo({ spot, km2: null, share: null, mpp: null, ms: null, missing: 0 });
    this.mark(spot, null, theme);
    if (!this.worker) {
      this.worker = new Worker(new URL('./viewshed-worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<ViewshedReply>) => this.receive(e.data);
      this.worker.onerror = () => this.onInfo(this.spot ? { spot: this.spot, km2: null, share: null, mpp: null, ms: null, missing: 0, error: 'worker' } : null);
    }
    const job: ViewshedJob = {
      id, lng: spot.lng, lat: spot.lat, eye: spot.eye, radiusKm: look.radiusKm, maxPx: look.maxPx, tiles: spot.tiles,
      seen: look.seen || theme.palette.accent, seenOpacity: look.seenOpacity, unseen: look.unseen, unseenOpacity: look.unseenOpacity, refraction: look.refraction,
    };
    this.worker.postMessage(job);
  }

  private receive(reply: ViewshedReply) {
    if (reply.id !== this.id || !this.spot || !this.theme) return;
    if (!reply.ok) { this.onInfo({ spot: this.spot, km2: null, share: null, mpp: null, ms: null, missing: 0, error: reply.error }); return; }
    this.last = { reply, spot: this.spot, theme: this.theme };
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(reply.blob);
    this.redraw(this.theme);
    this.onInfo({ spot: this.spot, km2: reply.km2, share: reply.share, mpp: reply.mpp, ms: reply.ms, missing: reply.missing });
  }

  /** Puts the drape and the mark on the map (again, after a style reload), under the module's layers. */
  redraw(theme: Theme) {
    const m = this.m;
    if (!m.getStyle()) return;
    if (this.last && this.url) {
      const { reply, spot } = this.last;
      const coordinates = reply.corners as [[number, number], [number, number], [number, number], [number, number]];
      const src = m.getSource(SRC) as { updateImage?: (o: { url: string; coordinates: typeof coordinates }) => void } | undefined;
      if (src?.updateImage) src.updateImage({ url: this.url, coordinates });
      else m.addSource(SRC, { type: 'image', url: this.url, coordinates });
      if (!m.getLayer(SRC)) m.addLayer({ id: SRC, type: 'raster', source: SRC, paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
      this.place();
      this.mark(spot, reply.km2, theme);
    } else if (this.spot) this.mark(this.spot, null, theme);
  }

  /** The drape sits under the Sight module's own polygon and contour when they are on the map. */
  place() {
    const m = this.m;
    if (m.getLayer(SRC) && m.getLayer('od:vedere')) m.moveLayer(SRC, 'od:vedere');
  }

  private mark(spot: ViewshedSpot, km2: number | null, theme: Theme) {
    const m = this.m;
    if (!m.getStyle()) return;
    const label = `${spot.label} · ${spot.eye} m${km2 === null ? '' : ` · ${Math.round(km2)} km²`}`;
    const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { label }, geometry: { type: 'Point', coordinates: [spot.lng, spot.lat] } }] };
    const src = m.getSource(SPOT) as { setData?: (d: GeoJSON.FeatureCollection) => void } | undefined;
    if (src?.setData) src.setData(data); else m.addSource(SPOT, { type: 'geojson', data });
    const accent = theme.palette.accent;
    if (!m.getLayer(SPOT)) {
      m.addLayer({ id: SPOT, type: 'circle', source: SPOT, paint: { 'circle-radius': 5, 'circle-color': accent, 'circle-stroke-color': theme.palette.bg, 'circle-stroke-width': 2 } });
      m.addLayer({ id: LABEL, type: 'symbol', source: SPOT,
        layout: { 'text-field': ['get', 'label'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': 11, 'text-letter-spacing': 0.08, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-allow-overlap': true },
        paint: { 'text-color': theme.ui?.['text-primary'] ?? theme.palette.ink, 'text-halo-color': theme.palette.bg, 'text-halo-width': 1.4 } });
    } else {
      m.setPaintProperty(SPOT, 'circle-color', accent);
      m.setPaintProperty(SPOT, 'circle-stroke-color', theme.palette.bg);
      m.setPaintProperty(LABEL, 'text-color', theme.ui?.['text-primary'] ?? theme.palette.ink);
      m.setPaintProperty(LABEL, 'text-halo-color', theme.palette.bg);
    }
  }

  /** Takes the viewshed off the map (the module went off). */
  clear() {
    this.id++;
    this.spot = null; this.last = null;
    const m = this.m;
    if (m.getStyle()) for (const id of [LABEL, SPOT, SRC]) { if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(id)) m.removeSource(id); }
    if (this.url) { URL.revokeObjectURL(this.url); this.url = null; }
    this.onInfo(null);
  }

  dispose() {
    this.clear();
    this.worker?.terminate(); this.worker = null;
  }
}
