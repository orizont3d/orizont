// The public build's twin of harta1918-frame.ts (scripts/public-allow.json `replace`): the two names other clips
// use, and a sheet that draws nothing. Only a clip with `furniture: 'harta1918'` (the unire-1918 story, not
// published) ever calls the drawing.
import type { Format } from '../../core/series-cards';

export { CASLON, project } from './frame-geo';

export function drawHarta1918Frame(_g: unknown, _w: number, _h: number, _format: Format, _f: unknown): void {}
