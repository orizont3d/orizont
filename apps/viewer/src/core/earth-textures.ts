// The three globe textures whose terms are not known (the art globe's specular and normal maps, the start globe's
// clouds) and their public-domain stand-ins made from NASA Earth Observatory images by
// pipeline/nasa_globe_textures.py. The public build has only the NASA files (scripts/public-assets-prune.ts drops the
// old three).

export type EarthTex = 'old' | 'nasa';
export type EarthTexKind = 'specular' | 'normal' | 'clouds' | 'clouds-start';

const FILES: Record<EarthTexKind, Record<EarthTex, string>> = {
  specular: { old: 'art-globe/earthspec1k.jpg', nasa: 'art-globe/earthspec-nasa-1k.jpg' },
  normal: { old: 'art-globe/EarthNormal.png', nasa: 'art-globe/EarthNormal-nasa.png' },
  // The start globe reads the same picture under two names (its React scene and the space layer).
  clouds: { old: 'textures/clouds.png', nasa: 'textures/clouds-nasa.png' },
  'clouds-start': { old: 'textures/clouds.png', nasa: 'textures/clouds-nasa.png' },
};

/** Which set the link asks for: 'old' only with exactly ?earthtex=old outside the public build, else 'nasa'. */
export function earthTex(search: string = typeof location === 'undefined' ? '' : location.search): EarthTex {
  if (import.meta.env.VITE_PUBLIC === '1') return 'nasa';   // the old files are not in the public build
  return new URLSearchParams(search).get('earthtex') === 'old' ? 'old' : 'nasa';
}

/** The old files the public build leaves out (their terms are not known). */
export const OLD_ONLY = (Object.values(FILES) as Record<EarthTex, string>[]).map((f) => f.old).filter((f, i, a) => a.indexOf(f) === i);

/** The file under public/ for that texture, relative (no leading slash): prefix it with the base URL. */
export function earthTexture(kind: EarthTexKind, search?: string): string {
  return FILES[kind][earthTex(search)];
}
