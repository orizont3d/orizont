// The tree models' pictures for the 2D legends, baked once by a trees' layer (EzTreesLayer.wantThumbs)
// with the map's own renderer, the layer's own materials (its colors per tree, the crown's occlusion, the lift, the far leaves kept)
// and its light, into a small offscreen WebGLRenderTarget, read back and kept as a canvas (core/tree-thumbs.ts). One render per
// model, never per frame. 17:50 (the legend's generic tree did not look like the map's): an orthographic view from the
// map's pitch and bearing (the crown seen from above as on the map; a vertical meter shortened by sin(pitch) as the map's is), a
// transparent ground; rendered at twice the size and drawn down to it (the edges smoothed).
import * as THREE from 'three';
import { setTreeThumb, type TreeThumb } from '../core/tree-thumbs';

export interface ThumbItem { key: string; bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry; hw: number; barkColor: THREE.Color; leafColor: THREE.Color }
/** The view: the map's pitch (degrees from the vertical) and bearing (degrees clockwise from north). 0 / 0: from the south, level. */
export interface ThumbView { pitch: number; bearing: number }

/** The pixels read back (rows bottom up, sRGB bytes) turned the right way up into a canvas `w` x `h`, drawn down to half. */
function toCanvas(px: Uint8Array, w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  const make = (a: number, b: number) => (typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: a, height: b }) : new OffscreenCanvas(a, b));
  const full = make(w, h), g = full.getContext('2d') as CanvasRenderingContext2D;
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  g.putImageData(img, 0, 0);
  const half = make(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))), g2 = half.getContext('2d') as CanvasRenderingContext2D;
  g2.imageSmoothingEnabled = true; g2.imageSmoothingQuality = 'high';
  g2.drawImage(full as CanvasImageSource, 0, 0, half.width, half.height);
  return half;
}

/** The camera for a view, around a tree 1 tall at the origin (z up, x east, y north), and the frame that holds its box: the
 *  picture's bounds in the camera's units and where the foot and the axis' top fall (shares of the picture). Pure (three.js math). */
export function thumbCamera(view: ThumbView, box: THREE.Box3, pad = 0.04) {
  const b = (view.bearing * Math.PI) / 180, e = ((90 - view.pitch) * Math.PI) / 180;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  cam.position.set(-Math.sin(b) * Math.cos(e) * 20, -Math.cos(b) * Math.cos(e) * 20, 0.5 + Math.sin(e) * 20);
  cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0.5); cam.updateMatrixWorld();
  const inv = cam.matrixWorldInverse, v = new THREE.Vector3();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { v.set(x, y, z).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  for (const z of [0, 1]) { v.set(0, 0, z).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  cam.left = x0; cam.right = x1; cam.bottom = y0; cam.top = y1; cam.updateProjectionMatrix();
  const at = (z: number) => { v.set(0, 0, z).applyMatrix4(inv); return { u: (v.x - x0) / (x1 - x0), w: (y1 - v.y) / (y1 - y0) }; };
  const foot = at(0), top = at(1);
  return { cam, aspect: (x1 - x0) / (y1 - y0), axisX: foot.u, footY: foot.w, topY: top.w };
}

/** Renders each item so that its axis (foot to top) is `px` tall, and keeps it by its key. The caller resets MapLibre's GL state
 *  before and after (EzTreesLayer.bakeThumbs). */
export function bakeTreeThumbs(r: THREE.WebGLRenderer, items: ThumbItem[], barkMat: THREE.Material, leafMat: THREE.Material, lights: THREE.Light[], px: number, view: ThumbView = { pitch: 90, bearing: 0 }): TreeThumb[] {
  const out: TreeThumb[] = [];
  const scene = new THREE.Scene();
  for (const l of lights) scene.add(l.clone());
  const prevTarget = r.getRenderTarget(), prevClear = r.getClearColor(new THREE.Color()), prevAlpha = r.getClearAlpha();
  for (const it of items) {
    const box = new THREE.Box3(); it.bark.computeBoundingBox(); it.leaves.computeBoundingBox(); box.union(it.bark.boundingBox!).union(it.leaves.boundingBox!);
    const c = thumbCamera(view, box), share = Math.max(0.05, c.footY - c.topY);
    const H = Math.max(8, Math.min(2048, Math.round((px * 2) / share))), W = Math.max(8, Math.min(2048, Math.round(H * c.aspect)));
    const target = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, colorSpace: THREE.SRGBColorSpace });
    const bark = new THREE.InstancedMesh(it.bark, barkMat, 1), leaves = new THREE.InstancedMesh(it.leaves, leafMat, 1);
    for (const [m, col] of [[bark, it.barkColor], [leaves, it.leafColor]] as const) { m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, col); m.frustumCulled = false; scene.add(m); }
    r.setRenderTarget(target); r.setClearColor(0x000000, 0); r.clear(true, true, true);
    r.render(scene, c.cam);
    const buf = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(target, 0, 0, W, H, buf);
    scene.remove(bark, leaves); bark.dispose(); leaves.dispose(); target.dispose();
    const img = toCanvas(buf, W, H);
    const t: TreeThumb = { img, w: (img as { width: number }).width, h: (img as { height: number }).height, axisX: c.axisX, footY: c.footY, topY: c.topY };
    setTreeThumb(it.key, t); out.push(t);
  }
  r.setRenderTarget(prevTarget); r.setClearColor(prevClear, prevAlpha);
  return out;
}
