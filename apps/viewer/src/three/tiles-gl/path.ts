// 'gl' is the default whenever the map renders on WebGL 2 (MapLibre's renderer); `?tiles3d=overlay` keeps the
// overlay to compare, `?tiles3d=gl` asks for the map's context. Pure (path.test.ts).

export type Tiles3dPath = 'gl' | 'overlay';

export interface PathChoice { path: Tiles3dPath; reason: string }

export function tiles3dPath(search: string, mapIsWebGL2: boolean): PathChoice {
  const asked = new URLSearchParams(search).get('tiles3d')?.trim().toLowerCase();
  if (asked === 'overlay') return { path: 'overlay', reason: 'asked in the link (?tiles3d=overlay)' };
  if (!mapIsWebGL2) return { path: 'overlay', reason: 'the map does not render on WebGL 2' };
  if (asked === 'gl') return { path: 'gl', reason: 'asked in the link (?tiles3d=gl)' };
  return { path: 'gl', reason: "the default: the map's WebGL 2 context, shared depth" };
}

/** True when `gl` is a WebGL 2 context (MapLibre's own; a duck test so it also holds in tests without a DOM). */
export const isWebGL2 = (gl: unknown): boolean =>
  typeof WebGL2RenderingContext !== 'undefined' ? gl instanceof WebGL2RenderingContext : !!gl && typeof (gl as { texImage3D?: unknown }).texImage3D === 'function';
