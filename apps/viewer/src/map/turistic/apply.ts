// The tourist map on a live MapLibre map (theme `teren-turistic`): its images (pictograms, trail marks) and the
// typography of the basemap's place names, which a theme's paint overrides cannot reach (fonts are layout).
// Call it after the style has loaded and again after a theme change; it is idempotent.
import type { Map as MLMap } from 'maplibre-gl';
import { TURISTIC_FONTS } from './glyphs';
import { turisticImages } from './icons';

export const TURISTIC_THEME = 'teren-turistic';

/** The typography of a basemap label layer by its id (OpenFreeMap positron ids), or null to leave it alone. */
export function placeTypography(layerId: string): { font: string; spacing: number; transform: 'none' | 'uppercase'; scale: number } | null {
  if (/^label_city/.test(layerId)) return { font: TURISTIC_FONTS.text, spacing: 0.04, transform: 'none', scale: 1 };
  if (/^label_town/.test(layerId)) return { font: TURISTIC_FONTS.text, spacing: 0.02, transform: 'none', scale: 0.95 };
  if (/^label_village/.test(layerId)) return { font: TURISTIC_FONTS.village, spacing: 0.02, transform: 'none', scale: 0.95 };
  return null;
}

function load(svg: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
}

/** Registers (or replaces) the set's images on the map. */
export async function ensureTuristicImages(m: MLMap): Promise<void> {
  for (const { id, svg, px, pixelRatio } of turisticImages()) {
    if (m.hasImage(id)) continue; // 21:10 (the pack's idle gate): an image already in is never replaced (a replace re-lays the symbols)
    const im = await load(svg);
    if (!im) continue;
    const c = document.createElement('canvas'); c.width = px; c.height = px;
    const g = c.getContext('2d')!; g.drawImage(im, 0, 0, px, px);
    const data = g.getImageData(0, 0, px, px);
    if (m.hasImage(id)) m.removeImage(id);
    m.addImage(id, data, { pixelRatio });
  }
}

/** The place names of the basemap in the tourist map's faces. */
export function applyTuristicTypography(m: MLMap): void {
  for (const l of m.getStyle().layers) {
    if (l.type !== 'symbol') continue;
    const t = placeTypography(l.id);
    if (!t) continue;
    m.setLayoutProperty(l.id, 'text-font', [t.font]);
    m.setLayoutProperty(l.id, 'text-letter-spacing', t.spacing);
    m.setLayoutProperty(l.id, 'text-transform', t.transform);
  }
}

/** Everything the theme needs on the map beyond its JSON; a no-op for any other theme. */
export async function applyTuristicStyle(m: MLMap, themeId: string): Promise<void> {
  if (themeId !== TURISTIC_THEME) return;
  applyTuristicTypography(m);
  await ensureTuristicImages(m);
}
