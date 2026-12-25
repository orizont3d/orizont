// The passing title (fx/title-pass.ts) on the map's canvas: the card's text drawn into a 2D canvas when it
// changes (text, spacing step, size), uploaded as a texture, one fullscreen quad at the card's opacity. One draw call.
import * as THREE from 'three';
import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { mapRenderer, releaseMapRenderer } from '../three/renderers';
import { titlePassNow, type TitleCard } from './title-pass';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */ `uniform sampler2D tex; uniform float uOpacity; varying vec2 vUv; void main() { vec4 c = texture2D(tex, vUv); gl_FragColor = vec4(c.rgb, c.a) * uOpacity; }`;

/** Draws the card on a 2D canvas the frame's size: a dark band behind white capitals, letter-spaced. */
export function drawTitleCard(g: CanvasRenderingContext2D, w: number, h: number, c: TitleCard) {
  g.clearRect(0, 0, w, h);
  const px = Math.round(c.size * h / 0.72);
  g.font = `700 ${px}px Fraunces, 'EB Garamond', Georgia, serif`;
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${(c.spacing * px).toFixed(1)}px`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const band = px * 1.9;
  g.fillStyle = 'rgba(6, 10, 16, 0.62)';
  g.fillRect(0, h / 2 - band / 2, w, band);
  g.fillStyle = '#ffffff';
  g.fillText(c.text.toUpperCase(), w / 2, h / 2 + px * 0.04, w * 0.94);
}

export class TitlePassLayer implements CustomLayerInterface {
  readonly id = 'look:title-pass';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private canvas = document.createElement('canvas');
  private tex = new THREE.CanvasTexture(this.canvas);
  private uniforms = { tex: { value: this.tex as THREE.Texture }, uOpacity: { value: 0 } };
  private key = '';
  drawCalls = 1;

  constructor() {
    this.tex.colorSpace = THREE.NoColorSpace; this.tex.premultiplyAlpha = true;
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  onRemove() { this.tex.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render() {
    const m = this.map, r = this.renderer, c = titlePassNow();
    if (!m || !r || !c) return;
    const cv = m.getCanvas();
    // Redrawn only when the text, the size or the spacing (in steps of 0.005 em) changes.
    const key = `${c.text}|${cv.width}x${cv.height}|${c.size}|${Math.round(c.spacing * 200)}`;
    if (key !== this.key) {
      this.key = key;
      if (this.canvas.width !== cv.width || this.canvas.height !== cv.height) { this.canvas.width = cv.width; this.canvas.height = cv.height; }
      const g = this.canvas.getContext('2d');
      if (g) drawTitleCard(g, cv.width, cv.height, c);
      this.tex.needsUpdate = true;
    }
    this.uniforms.uOpacity.value = c.opacity;
    r.resetState();
    r.render(this.scene, this.camera);
  }
}
