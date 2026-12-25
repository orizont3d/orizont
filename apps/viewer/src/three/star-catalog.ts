// The app's naked-eye star catalogue (pipeline/stars.py, HYG, magnitude <= 6.2), unpacked: RA in hours, Dec in
// degrees, magnitude and B-V colour index.
import { toUnitSphere } from './globe-math';

export interface Catalogue { ra: Float32Array; dec: Float32Array; mag: Float32Array; ci: Float32Array; count: number }

export async function loadCatalogue(base = import.meta.env.BASE_URL): Promise<Catalogue | null> {
  try {
    const res = await fetch(`${base}space/stars.bin`);
    if (!res.ok) return null;
    const view = new DataView(await res.arrayBuffer());
    const n = view.byteLength / 8;
    const c = { ra: new Float32Array(n), dec: new Float32Array(n), mag: new Float32Array(n), ci: new Float32Array(n), count: n };
    for (let i = 0; i < n; i++) {
      c.ra[i] = (view.getUint16(i * 8, true) / 65535) * 24;
      c.dec[i] = (view.getInt16(i * 8 + 2, true) / 32767) * 90;
      c.mag[i] = view.getInt16(i * 8 + 4, true) / 1000;
      c.ci[i] = view.getInt16(i * 8 + 6, true) / 1000;
    }
    return c;
  } catch {
    return null;
  }
}

/** The catalogue as points on the unit sphere (the sky at GMST 0) with each star's magnitude and colour index, for the
 *  stars' shaders (aMag, aCi). */
export function starGeometry(THREE: typeof import('three'), cat: Catalogue) {
  const pos = new Float32Array(cat.count * 3);
  for (let i = 0; i < cat.count; i++) pos.set(toUnitSphere(cat.ra[i] * 15, cat.dec[i]), i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aMag', new THREE.BufferAttribute(cat.mag, 1));
  g.setAttribute('aCi', new THREE.BufferAttribute(cat.ci, 1));
  return g;
}

/** A text label as a sprite that keeps its size on screen. */
export function textSprite(THREE: typeof import('three'), text: string, color = 'rgba(210,255,255,0.92)', px = 28) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = `600 ${px}px Inter, system-ui, sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 16;
  c.width = w; c.height = px + 12;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 8, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthWrite: false, depthTest: false, transparent: true }));
  sp.scale.set((w / c.height) * 0.032, 0.032, 1);
  return sp;
}
