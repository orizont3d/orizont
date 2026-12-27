import type { Story } from '../../core/stories';
import type { Lang } from '../../core/types';
import { places, resolveTheme } from '../../core/config';
import { mapGlobeInset } from '../globe-inset';
import { miniGlobe } from '../mini-globe-draw';

/** The clip's mini-globe, MapLibre's own (fx.hud.miniGlobeSource 'map': the country's outline, the place's dot) with
 *  the painted skin standing in when it cannot be made, else the skin. */
export async function globeFor(story: Story, hud: { miniGlobeSource?: 'skin' | 'map' } | undefined, at: [number, number], px: number, lang: Lang): Promise<OffscreenCanvas | null> {
  if (hud?.miniGlobeSource === 'map') {
    const theme = resolveTheme(story.theme), pl = places[story.place];
    const made = await mapGlobeInset(theme.basemap.style, { lng: at[0], lat: at[1], name: pl?.name?.[lang] ?? '' }, Math.round(px), lang, { dot: theme.palette.accent, border: '#ffffff' });
    if (made) return made;
  }
  return miniGlobe(import.meta.env.BASE_URL, at[0], at[1], px);
}
