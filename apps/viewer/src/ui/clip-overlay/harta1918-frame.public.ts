// The old sheet round a clip with `furniture: 'harta1918'`: the slot `sheet1918` (core/private-slots.ts) draws it, and
// with nothing registered no sheet is drawn. A frame is drawn in one go, so the drawing is loaded before the first one
// (loadSheet1918, awaited by prepareCharts).
import type { Format } from '../../core/series-cards';
import { privateModule, type PrivateModules } from '../../core/private-slots';

export { CASLON, project } from './frame-geo';

type Draw = PrivateModules['sheet1918']['drawHarta1918Frame'];
let sheet: Draw | null = null;

/** Loads the drawing for a clip that asks for the sheet; nothing for any other clip. */
export async function loadSheet1918(clip: { clip?: unknown }): Promise<void> {
  if ((clip.clip as { furniture?: string } | undefined)?.furniture !== 'harta1918') return;
  sheet = (await privateModule('sheet1918'))?.drawHarta1918Frame ?? null;
}

export function drawHarta1918Frame(g: Parameters<Draw>[0], w: number, h: number, format: Format, f: Parameters<Draw>[4]): void {
  sheet?.(g, w, h, format, f);
}
