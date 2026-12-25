import { Map as MLMap, type StyleSpecification } from 'maplibre-gl';
import { setCountryBorder } from '../map/country-border';

/** The zoom at which the globe's disc spans `share` of a square of `px` pixels: MapLibre's world is 512 px wide at
 *  zoom 0 and the globe's circumference, so its diameter is that over pi. */
export const insetZoom = (px: number, share = 0.92) => Math.log2((px * share * Math.PI) / 512);

export function mapGlobeInset(style: string | StyleSpecification, place: { lng: number; lat: number; name: string }, px: number, lang: 'ro' | 'en', colors: { dot: string; border: string }, timeoutMs = 8000): Promise<OffscreenCanvas | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const div = document.createElement('div');
  div.style.cssText = `position:fixed;left:-${px + 100}px;top:0;width:${px}px;height:${px}px;pointer-events:none;`;
  div.setAttribute('aria-hidden', 'true');
  document.body.appendChild(div);
  return new Promise((resolve) => {
    let m: MLMap | null = null, done = false;
    const finish = (out: OffscreenCanvas | null) => {
      if (done) return; done = true;
      clearTimeout(timer);
      try { m?.remove(); } catch { /* removed already */ }
      div.remove();
      resolve(out);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      m = new MLMap({ container: div, style, center: [place.lng, place.lat], zoom: insetZoom(px), minZoom: -3, interactive: false, attributionControl: false, fadeDuration: 0, canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true } });
    } catch { finish(null); return; }
    m.on('error', () => { /* a missing tile is no reason to give up: the idle still comes */ });
    m.once('style.load', () => {
      if (!m) return;
      m.setProjection({ type: 'globe' });
      // Only the country's outline and name and the place's dot: the basemap's own labels (other countries) off.
      for (const l of m.getStyle().layers) if (l.type === 'symbol') m.setLayoutProperty(l.id, 'visibility', 'none');
      setCountryBorder(m, 1, lang, colors.border);
      m.addSource('fx:inset-place', { type: 'geojson', data: { type: 'Feature', properties: { name: place.name }, geometry: { type: 'Point', coordinates: [place.lng, place.lat] } } });
      m.addLayer({ id: 'fx:inset-place-halo', type: 'circle', source: 'fx:inset-place', paint: { 'circle-radius': Math.max(6, px / 22), 'circle-color': colors.dot, 'circle-opacity': 0.35, 'circle-blur': 0.6 } });
      m.addLayer({ id: 'fx:inset-place', type: 'circle', source: 'fx:inset-place', paint: { 'circle-radius': Math.max(3, px / 48), 'circle-color': colors.dot, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } });
      m.once('idle', () => {
        if (!m) return;
        try {
          const src = m.getCanvas(), out = new OffscreenCanvas(px, px), g = out.getContext('2d')!;
          g.drawImage(src, 0, 0, src.width, src.height, 0, 0, px, px);
          finish(out);
        } catch { finish(null); }
      });
    });
  });
}
