// The names on the sky as quads of a fixed size on screen, anchored at their star or figure on the dome. One
// canvas holds every name (light ink on a dark outline); the vertex shader moves each corner by its pixels after the
// projection, so the size does not depend on MapLibre's matrix. Decided by core/sky-labels.ts; nothing moves here.
import * as THREE from 'three';
import { LABEL_HALO, LABEL_INK, LABEL_PX, type SkyLabel } from '../core/sky-labels';

const VERT = /* glsl */ `
attribute vec2 aCorner;
attribute vec2 aUv;
uniform vec2 uViewport;
uniform float uLabelRatio;
varying vec2 vUv;
void main() {
  vec4 clip = projectionMatrix * vec4(position, 1.0);
  clip.z = clip.w * 0.999995;
  clip.xy += aCorner * uLabelRatio * 2.0 / uViewport * clip.w;
  gl_Position = clip;
  vUv = aUv;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uFade;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * uFade;
  gl_FragColor = vec4(t.rgb * a, a);
}`;

/** The canvas is drawn at twice the CSS size, whatever the screen's ratio, so Play and the export sample the same texels. */
const SCALE = 2;
const PAD = 4;

export interface LabelUniforms { uViewport: { value: THREE.Vector2 }; uLabelRatio: { value: number }; uFade: { value: number } }

/** The mesh of the names (`toLocal` turns a dome vector into the layer's local metres), or null when there is none or
 *  no canvas to write on. The caller disposes the geometry, the material and its map. */
export function skyLabelMesh(labels: SkyLabel[], toLocal: (v: [number, number, number]) => number[], uniforms: LabelUniforms): THREE.Mesh | null {
  if (!labels.length || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = (l: SkyLabel) => `${l.kind === 'star' ? 600 : 500} ${(l.kind === 'star' ? LABEL_PX.star : LABEL_PX.constellation) * SCALE}px Inter, system-ui, sans-serif`;
  const text = (l: SkyLabel) => (l.kind === 'star' ? l.name : l.name.toUpperCase());
  const spacing = (l: SkyLabel) => { (ctx as unknown as { letterSpacing?: string }).letterSpacing = l.kind === 'star' ? '0px' : `${1.5 * SCALE}px`; };
  const rowH = (Math.max(LABEL_PX.star, LABEL_PX.constellation) + 2 * PAD) * SCALE;
  const widths = labels.map((l) => { ctx.font = font(l); spacing(l); return Math.ceil(ctx.measureText(text(l)).width) + 2 * PAD * SCALE; });
  canvas.width = Math.max(...widths);
  canvas.height = rowH * labels.length;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const pos: number[] = [], corner: number[] = [], uv: number[] = [], index: number[] = [];
  labels.forEach((l, k) => {
    const y0 = k * rowH, w = widths[k];
    ctx.font = font(l); spacing(l);
    ctx.strokeStyle = LABEL_HALO; ctx.lineWidth = 3 * SCALE;
    ctx.strokeText(text(l), PAD * SCALE, y0 + rowH / 2);
    ctx.fillStyle = LABEL_INK;
    ctx.fillText(text(l), PAD * SCALE, y0 + rowH / 2);
    // CSS pixels from the anchor: a star's name to its right, a constellation's centred on its point.
    const cw = w / SCALE, ch = rowH / SCALE;
    const x0 = l.kind === 'star' ? LABEL_PX.gap : -cw / 2;
    const p = toLocal(l.v);
    const u1 = w / canvas.width, vTop = 1 - y0 / canvas.height, vBottom = 1 - (y0 + rowH) / canvas.height;
    const base = k * 4;
    for (const [cx, cy, u, v] of [[x0, -ch / 2, 0, vBottom], [x0 + cw, -ch / 2, u1, vBottom], [x0 + cw, ch / 2, u1, vTop], [x0, ch / 2, 0, vTop]]) {
      pos.push(p[0], p[1], p[2]); corner.push(cx, cy); uv.push(u, v);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; map.magFilter = THREE.LinearFilter;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...uniforms, uMap: { value: map } }, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

export function disposeLabelMesh(mesh: THREE.Mesh | undefined) {
  if (!mesh) return;
  mesh.geometry.dispose();
  const m = mesh.material as THREE.ShaderMaterial;
  (m.uniforms.uMap?.value as THREE.Texture | undefined)?.dispose();
  m.dispose();
}
