// Map icons from the same Lucide set as the interface, drawn to images in the theme's colours.
import { createElement } from 'react';
import { Building2, Castle, Cross, Dumbbell, Eye, Flag, GraduationCap, Landmark, Plane, ShoppingBag, Star, Store, TrainFront, Trees, Utensils, Waves, type LucideIcon } from 'lucide-react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';

export const LANDMARK_ICONS: Record<string, LucideIcon> = {
  airport: Plane, station: TrainFront, stadium: Flag, mall: ShoppingBag, university: GraduationCap, hospital: Cross,
  park: Trees, forest: Trees, lake: Waves, castle: Castle, viewpoint: Eye, attraction: Star,
};

/** The service groups of the POI layer: the icon says what a lit zone is made of. */
export const GROUP_ICONS: Record<string, LucideIcon> = {
  food: Utensils, market: Store, shop: ShoppingBag, health: Cross, education: GraduationCap, culture: Landmark, sport: Dumbbell, public: Building2,
};

/** The icons drawn so far per map (a placeholder from the missing-image resolver does not count). */
const drawn = new WeakMap<MLMap, Set<string>>();
/** An icon's size: 48 px at pixelRatio 2. The resolver's placeholder has the same, so the real one can replace it. */
export const ICON_PX = 48;
export const isIconId = (id: string) => id.startsWith('lm-') || id.startsWith('grp-');

/** Adds `lm-<kind>-<theme>` and `grp-<group>-<theme>` images (24 px, 2x); resolves when all are in. A placeholder
 *  put by the missing-image resolver while the svg loads (no "image could not be loaded" warning) is replaced
 *  in place. */
export async function addLandmarkIcons(m: MLMap, theme: Theme): Promise<void> {
  const color = theme.ui?.['text-primary'] ?? theme.palette.ink;
  const bg = theme.ui?.['surface-panel'] ?? theme.palette.bg;
  const border = theme.ui?.['border-strong'] ?? theme.palette.ink;
  // React's string renderer (about 60 KB gzip) loads with the first city map that draws icons, not with the app
  const { renderToStaticMarkup } = await import('react-dom/server');
  const wanted = [...Object.entries(LANDMARK_ICONS).map(([k, I]) => [`lm-${k}`, I] as const), ...Object.entries(GROUP_ICONS).map(([k, I]) => [`grp-${k}`, I] as const)];
  await Promise.all(wanted.map(([key, Icon]) => new Promise<void>((resolve) => {
    const id = `${key}-${theme.id}`;
    const done = drawn.get(m) ?? new Set<string>();
    drawn.set(m, done);
    if (done.has(id) && m.hasImage(id)) { resolve(); return; }
    // The Lucide svg stays whole (its stroke attributes live on its root), nested in a circle; drawn through a
    // canvas so the map gets plain pixels whatever the browser does with svg images.
    const inner = renderToStaticMarkup(createElement(Icon, { size: 14, strokeWidth: 1.75, color })).replace('<svg ', '<svg x="5" y="5" ');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${bg}" stroke="${border}" stroke-width="1"/>${inner}</svg>`;
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = 48; c.height = 48;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, 48, 48);
        const data = ctx.getImageData(0, 0, ICON_PX, ICON_PX);
        if (m.hasImage(id)) m.updateImage(id, data); else m.addImage(id, data, { pixelRatio: 2 });
        done.add(id);
      } catch { /* the name still shows without the icon */ }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  })));
}
