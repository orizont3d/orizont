// The export records the map's canvas, not
// the HTML over it, so the quiz popup (map/dom-pop.ts) is copied into the frame: its element cloned with every computed
// style written inline, drawn through an SVG foreignObject into an image, placed where it stands over the map. The
// copy is remade only when the popup's look changes (cached by its markup and size). The fonts are the system's (the
// app loads no web font for it), which an SVG image draws too.
const cache = new Map<string, HTMLImageElement>();

function inline(src: Element, dst: Element) {
  const cs = getComputedStyle(src);
  let css = '';
  for (let i = 0; i < cs.length; i++) { const p = cs[i]; css += `${p}:${cs.getPropertyValue(p)};`; }
  (dst as HTMLElement).setAttribute('style', css);
  for (let i = 0; i < src.children.length; i++) inline(src.children[i], dst.children[i]);
}

/** The popup element as an image with its place over the map (CSS pixels from the map's top-left), or null. */
export async function rasterPopup(el: HTMLElement | null, map: HTMLElement): Promise<{ img: HTMLImageElement; x: number; y: number; w: number; h: number } | null> {
  if (!el) return null;
  const r = el.getBoundingClientRect(), c = map.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  const clone = el.cloneNode(true) as HTMLElement;
  inline(el, clone);
  // its place comes from the drawing, not from MapLibre's transform
  clone.style.transform = 'none'; clone.style.position = 'static'; clone.style.left = '0'; clone.style.top = '0'; clone.style.margin = '0';
  const w = Math.ceil(r.width), h = Math.ceil(r.height);
  const html = new XMLSerializer().serializeToString(clone);
  const key = `${w}x${h}:${html}`;
  let img = cache.get(key);
  if (!img) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml">${html}</div></foreignObject></svg>`;
    img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode().catch(() => undefined);
    if (cache.size > 40) cache.clear();
    cache.set(key, img);
  }
  return { img, x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height };
}
