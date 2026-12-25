// 2.34 / X7: the base map is a live dependency on OpenFreeMap, a free service with no guarantee. Our own copy of its
// planet (PMTiles on R2, tools/planet-tiles) exists; this is the switch that makes the app use it. With
// VITE_BASEMAP_BASE set at build time (the folder that holds the mirrored styles, ending in "/"), every theme's
// `basemap.style` pointing at an OpenFreeMap style is read from `<base>styles/<name>.json` instead: the same style,
// rewritten by tools/basemap-mirror/mirror-styles.mjs to read the planet PMTiles, the glyphs and the sprites from our
// own host. Without the variable nothing changes (the default, so Play and the exports keep OpenFreeMap).
const OFM_STYLE = /^https:\/\/tiles\.openfreemap\.org\/styles\/([a-z0-9-]+)\/?$/i;

/** The mirror's base from the build (undefined: no mirror). Always ends in "/". */
export function mirrorBase(env: Record<string, unknown> = import.meta.env): string | undefined {
  const b = env.VITE_BASEMAP_BASE;
  if (typeof b !== 'string' || !b.trim()) return undefined;
  const t = b.trim();
  return t.endsWith('/') ? t : `${t}/`;
}

/** A theme's style URL as served: the mirror's copy of an OpenFreeMap style, or the URL unchanged. */
export function mirroredStyle(url: string, base: string | undefined = mirrorBase()): string {
  if (!base) return url;
  const m = OFM_STYLE.exec(url);
  return m ? `${base}styles/${m[1].toLowerCase()}.json` : url;
}

/** The OpenFreeMap style names the themes use (the mirror must hold each of them). */
export function ofmStyleNames(urls: string[]): string[] {
  return [...new Set(urls.map((u) => OFM_STYLE.exec(u)?.[1]?.toLowerCase()).filter((x): x is string => !!x))].sort();
}
