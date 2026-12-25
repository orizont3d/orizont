// Labels pinned to places in the scene (counters, notes), drawn in the map's WebGL context so they are in the exported
// frames. Each label is a card (white text on a dark card, contrast over 12:1) on a thin stalk standing `lift` metres
// over its place; the card keeps its size on screen and faces the viewer. The effect's `fill` gives each label's
// lines, opacity and how many characters show (the typewriter; all of them under reduced motion) for the time and the
// park's stage; a card is redrawn only when its text changes. The text is also said in the step's text or the effect's
// note: the canvas is not read by screen readers.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { parkGrowNow } from '../core/park-grow';
import { prefersReducedMotion } from '../core/motion';
import { stageOf, type Stage } from '../core/park-fx-common';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';

export interface LabelPin { at: [number, number]; lift: number; /** Ground height (m above sea level); unset: sampled. */ ground?: number }
export interface LabelState { lines: string[]; alpha: number; /** Characters shown (all when unset). */ chars?: number }
export type LabelsFill = (t: number, stage: Stage) => LabelState[];

const W = 640, H = 150;

function drawCard(c: HTMLCanvasElement, lines: string[]) {
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  if (!lines.length || !lines.join('')) return 0;
  const big = '600 48px Inter, "Noto Sans", system-ui, sans-serif', small = '400 30px Inter, "Noto Sans", system-ui, sans-serif';
  g.font = big; let w = g.measureText(lines[0]).width;
  g.font = small; for (const l of lines.slice(1)) w = Math.max(w, g.measureText(l).width);
  const bw = Math.min(W, w + 48), bh = lines.length > 1 ? 120 : 76, x = (W - bw) / 2, y = H - bh;
  g.fillStyle = 'rgba(12,18,26,0.82)';
  g.beginPath(); g.roundRect(x, y, bw, bh, 18); g.fill();
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = big; g.fillText(lines[0], W / 2, y + 56);
  g.font = small; g.fillStyle = '#e4ebf2'; if (lines[1]) g.fillText(lines[1], W / 2, y + 100);
  return bw;
}

export class FxLabelsLayer implements CustomLayerInterface {
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  readonly id: string;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private still = prefersReducedMotion();
  private items: { pin: LabelPin; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; card: THREE.Mesh; stalk: THREE.Line; text: string; u: { uAt: { value: THREE.Vector3 }; uVp: { value: THREE.Vector2 }; uA: { value: number } } }[] = [];
  private stalkMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false });
  fill: LabelsFill;
  readonly anchor: [number, number];

  constructor(id: string, anchor: [number, number], pins: LabelPin[], fill: LabelsFill) {
    this.id = id; this.anchor = anchor; this.fill = fill;
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    for (const pin of pins) {
      const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      const u = { uAt: { value: new THREE.Vector3() }, uVp: { value: new THREE.Vector2(1, 1) }, uA: { value: 0 } };
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthTest: false, depthWrite: false,
        uniforms: { ...u, uTex: { value: tex }, uSize: { value: new THREE.Vector2(W / 2, H / 2) } },
        vertexShader: /* glsl */ `
          uniform vec3 uAt; uniform vec2 uVp; uniform vec2 uSize; varying vec2 vUv;
          void main() {
            vec4 c = projectionMatrix * modelViewMatrix * vec4(uAt, 1.0);
            c.xy += position.xy * uSize * 2.0 / uVp * c.w;
            vUv = uv; gl_Position = c;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uTex; uniform float uA; varying vec2 vUv;
          void main() { vec4 t = texture2D(uTex, vUv); gl_FragColor = vec4(t.rgb, t.a * uA); }`,
      });
      const card = new THREE.Mesh(quad, mat); card.frustumCulled = false;
      const sg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
      const stalk = new THREE.Line(sg, this.stalkMat); stalk.frustumCulled = false;
      this.scene.add(stalk, card);
      this.items.push({ pin, canvas, tex, card, stalk, text: '', u });
    }
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    this.toLocal = localFrame({ lng: this.anchor[0], lat: this.anchor[1] }, this.origin);
  }
  onRemove() {
    for (const it of this.items) { it.tex.dispose(); (it.card.material as THREE.Material).dispose(); it.stalk.geometry.dispose(); }
    this.stalkMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.toLocal || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const states = this.fill(this.still ? 0 : animSeconds(), stageOf(parkGrowNow()));
    let any = false, moving = false;
    this.items.forEach((it, i) => {
      const s = states[i];
      const shown = s && s.alpha > 0.01;
      it.card.visible = it.stalk.visible = !!shown;
      if (!shown) return;
      any = true;
      const chars = this.still || s.chars === undefined ? Infinity : s.chars;
      let left = chars;
      const lines = s.lines.map((l) => { const part = l.slice(0, Math.max(0, left)); left -= l.length; return part; });
      if (chars !== Infinity && chars < s.lines.join('').length) moving = true;
      const text = lines.join('\n');
      if (text !== it.text) { it.text = text; drawCard(it.canvas, lines); it.tex.needsUpdate = true; }
      const [x, y] = this.toLocal!(it.pin.at[0], it.pin.at[1]);
      const g = it.pin.ground ?? this.map!.queryTerrainElevation?.(it.pin.at) ?? 0;
      it.u.uAt.value.set(x, y, g + it.pin.lift);
      it.u.uVp.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
      const dpr = gl.drawingBufferHeight / Math.max(1, this.map!.getCanvas().clientHeight);
      ((it.card.material as THREE.ShaderMaterial).uniforms.uSize.value as THREE.Vector2).set((W / 2) * dpr, (H / 2) * dpr);
      it.u.uA.value = s.alpha;
      const p = it.stalk.geometry.getAttribute('position') as THREE.BufferAttribute;
      p.setXYZ(0, x, y, g); p.setXYZ(1, x, y, g + it.pin.lift); p.needsUpdate = true;
    });
    if (!any) return;
    this.stalkMat.opacity = 0.8 * Math.max(...states.map((s) => s?.alpha ?? 0));
    if (moving) nextFrame(this.map);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
