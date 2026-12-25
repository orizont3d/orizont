// fx.paperEdge: the paper over the live map outside a ragged edge, the field of core/paper-edge.ts
// The sheet the watercolour engine's own paper tile (the same seed, the same
// paper). One quad over everything, labels too; nothing moves, so it needs no clock.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { hashString, paperPixels } from '../core/watercolour/engine/index.js';
import { PAPER_EDGE_GLSL, paperTile, type PaperEdgeLook } from '../core/paper-edge';
import { parseHex } from '../core/color';
import { mapRenderer, releaseMapRenderer } from './renderers';

/** The engine's paper colour (engine/paper.js PAPER), for the tint. */
const PAPER = [245, 238, 224];

const VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */ `
precision highp float; precision highp int;
uniform vec2 uFrame; uniform vec2 uCentre; uniform float uRadius; uniform float uSheet; uniform float uOpacity;
uniform uint uSeed; uniform sampler2D uPaper; uniform vec3 uTint; uniform float uTile;
${PAPER_EDGE_GLSL}
void main() {
  vec2 p = gl_FragCoord.xy - uFrame * 0.5;
  float cover = (1.0 - peEdge(p)) * uOpacity;
  if (cover <= 0.001) discard;
  // The canvas is sRGB and the tile holds sRGB bytes: written as they are (no colour conversion on this quad).
  vec3 paper = texture2D(uPaper, gl_FragCoord.xy / uTile).rgb * uTint;
  gl_FragColor = vec4(paper, cover);
}`;

export class PaperEdgeLayer implements CustomLayerInterface {
  readonly id = 'three:paper-edge';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private paper?: THREE.DataTexture;
  private seed = '';
  /** The paper tile's size now (0: to be made); it follows the frame's width as the engine's own tile does. */
  private tile = 0;
  private uniforms = {
    uFrame: { value: new THREE.Vector2(1, 1) }, uCentre: { value: new THREE.Vector2(0.5, 0.5) }, uRadius: { value: 0.8 }, uSheet: { value: 0 }, uOpacity: { value: 1 },
    uSeed: { value: 0 }, uPaper: { value: null as THREE.Texture | null }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTile: { value: 512 },
  };

  constructor(look: PaperEdgeLook) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false }));
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.set(look);
  }

  set(look: PaperEdgeLook) {
    const u = this.uniforms;
    // The frame's y grows down in the look (as fx.watercolour's cy), up in the shader.
    u.uCentre.value.set(look.cx, 1 - look.cy); u.uRadius.value = look.radius; u.uSheet.value = look.shape === 'sheet' ? 1 : 0; u.uOpacity.value = look.opacity;
    const tint = look.color ? parseHex(look.color) : null;
    u.uTint.value.set(tint ? tint[0] / PAPER[0] : 1, tint ? tint[1] / PAPER[1] : 1, tint ? tint[2] / PAPER[2] : 1);
    if (look.seed !== this.seed) { this.seed = look.seed; u.uSeed.value = hashString(look.seed) >>> 0; this.tile = 0; }
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  onRemove() { this.paper?.dispose(); this.paper = undefined; this.tile = 0; releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map, r = this.renderer;
    if (!m || !r || this.uniforms.uOpacity.value <= 0) return;
    // On the globe the frame is no longer a sheet of the city: the paper leaves as the projection turns.
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const c = m.getCanvas();
    this.uniforms.uFrame.value.set(c.width, c.height);
    const tile = paperTile(c.width);
    if (tile !== this.tile) {
      // The engine's cold-press paper, generated from the seed (no image file); it tiles. Made again only when the
      // seed or the frame's width changes.
      this.tile = tile;
      this.paper?.dispose();
      this.paper = new THREE.DataTexture(new Uint8Array(paperPixels(this.uniforms.uSeed.value, tile).buffer), tile, tile, THREE.RGBAFormat);
      this.paper.wrapS = this.paper.wrapT = THREE.RepeatWrapping; this.paper.magFilter = this.paper.minFilter = THREE.LinearFilter; this.paper.needsUpdate = true;
      this.uniforms.uPaper.value = this.paper; this.uniforms.uTile.value = tile;
    }
    r.resetState();
    r.setViewport(0, 0, c.width, c.height);
    r.render(this.scene, this.camera);
  }
}
