// The season's wind as glowing trails inside the disc (core/season-wind.ts). One static buffer (a ribbon of
// TRAIL_SEGMENTS quads per particle) built once; every frame only uniforms change (the distance travelled, the
// direction, the colours, the opacity), and the vertex shader places each ribbon on its chord exactly as
// core/season-wind.ts headOf / trailPoint do. World-space ribbons a little above the roofs, additive with a soft
// cross profile (a glow, not a fill), depth tested so the buildings hide them and depth not written. No textures,
// no render targets. The clock is animSeconds (the export frame's time while a clip is recorded); under reduced
// motion (live only) the trails stand still.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { changeTo, countAt, distanceAt, particlesOf, stateAt, type SeasonWindLook, type WindChange, type WindState } from '../core/season-wind';
import type { Disc } from '../core/disc-clip';
import { qualityLevel } from '../map/quality';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const TRAIL_SEGMENTS = 10;

const VERT = /* glsl */ `
attribute vec4 aPart;   // offset (m), phase, height (m), speed factor
attribute vec2 aRib;    // along the trail (0 head .. 1 tail), side (-1 .. 1)
uniform float uR, uDist, uDir, uTrail, uWidth;
varying float vAlong;
varying float vSide;
varying float vFade;
void main() {
  float off = aPart.x;
  float half_ = sqrt(max(0.0, uR * uR - off * off));
  float period = 2.0 * half_ + 0.25 * uR;
  float q = mod(aPart.y * period + uDist * aPart.w, period);
  float s = q - half_;
  float alive = q <= 2.0 * half_ ? 1.0 : 0.0;
  float a = clamp(s - uTrail * aRib.x, -half_, half_);
  // born and dying softly at the rim (25 m), shorter chords fainter at the edge of the disc
  float rim = smoothstep(0.0, 25.0, s + half_) * smoothstep(0.0, 25.0, half_ - s);
  vFade = alive * rim * smoothstep(0.0, 30.0, half_);
  vec2 f = vec2(sin(uDir), cos(uDir));
  vec2 r = vec2(cos(uDir), -sin(uDir));
  float w = uWidth * mix(1.0, 0.35, aRib.x);
  vec2 xy = f * a + r * (off + aRib.y * w);
  vAlong = aRib.x;
  vSide = aRib.y;
  gl_Position = projectionMatrix * vec4(xy, aPart.z, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uHead, uTail;
uniform float uOpacity;
varying float vAlong;
varying float vSide;
varying float vFade;
void main() {
  float core = exp(-vSide * vSide * 6.0);          // bright core, soft glow at the ribbon's sides
  float tail = pow(1.0 - vAlong, 1.6);             // the trail fades behind the head
  float a = uOpacity * vFade * core * tail;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(uHead, uTail, vAlong) * a, a);
}`;

export class SeasonWindLayer implements CustomLayerInterface {
  readonly id = 'three:season-wind';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    uniforms: { uR: { value: 0 }, uDist: { value: 0 }, uDir: { value: 0 }, uTrail: { value: 0 }, uWidth: { value: 0 }, uHead: { value: new THREE.Color() }, uTail: { value: new THREE.Color() }, uOpacity: { value: 0 } },
  });
  private change: WindChange | null = null;
  private level = -1;
  private frozenAt: number | null = null;

  private look: SeasonWindLook;
  private disc: Disc;
  constructor(look: SeasonWindLook, disc: Disc) { this.look = look; this.disc = disc; }

  /** A step's state: blended from what is drawn now over look.blend seconds of the clip clock. */
  setState(look: SeasonWindLook, disc: Disc, to: WindState) {
    const rebuild = look.count !== this.look.count || look.seed !== this.look.seed || look.minHeight !== this.look.minHeight || look.maxHeight !== this.look.maxHeight || disc.radius !== this.disc.radius || disc.centre[0] !== this.disc.centre[0] || disc.centre[1] !== this.disc.centre[1];
    this.look = look; this.disc = disc;
    this.change = changeTo(this.change, to, animSeconds(), look.blend);
    if (rebuild && this.map) this.build();
    this.map?.triggerRepaint();
  }

  /** The first state, drawn at once (entering a step directly shows that step's wind, not a blend). */
  setFirst(to: WindState) { this.change = changeTo(null, to, animSeconds(), 0); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() { this.clear(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined; }

  private clear() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; } }

  private build() {
    this.clear();
    localFrame(this.disc.centre, this.origin);
    this.level = qualityLevel(this.map);
    const r = this.radius();
    const parts = particlesOf(countAt(this.look.count, this.level), r, this.look);
    const perPart = (TRAIL_SEGMENTS + 1) * 2;
    const part = new Float32Array(parts.length * perPart * 4), rib = new Float32Array(parts.length * perPart * 2);
    const index: number[] = [];
    parts.forEach((p, i) => {
      for (let j = 0; j <= TRAIL_SEGMENTS; j++) for (let k = 0; k < 2; k++) {
        const v = i * perPart + j * 2 + k;
        part.set([p.offset, p.phase, p.height, p.speed], v * 4);
        rib.set([j / TRAIL_SEGMENTS, k ? 1 : -1], v * 2);
      }
      for (let j = 0; j < TRAIL_SEGMENTS; j++) { const a = i * perPart + j * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(parts.length * perPart * 3), 3)); // unused, three wants one
    g.setAttribute('aPart', new THREE.BufferAttribute(part, 4));
    g.setAttribute('aRib', new THREE.BufferAttribute(rib, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  private radius() { return this.disc.radius * (1 - this.look.inset); }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || !this.change || !this.map) return;
    if (!exporting() && qualityLevel(this.map) !== this.level) this.build();
    let t = animSeconds();
    // Reduced motion (live only): the trails held where they were when it was asked.
    if (!exporting() && prefersReducedMotion()) { this.frozenAt ??= t; t = this.frozenAt; } else this.frozenAt = null;
    const st = stateAt(this.change, t);
    const blending = t < this.change.at + this.change.blend;
    if (st.opacity <= 0.001) { if (blending) this.map.triggerRepaint(); return; }
    const u = this.mat.uniforms;
    u.uR.value = this.radius();
    u.uDist.value = distanceAt(this.change, t);
    u.uDir.value = (st.toDeg * Math.PI) / 180;
    u.uTrail.value = this.look.trail;
    u.uWidth.value = this.look.width;
    (u.uHead.value as THREE.Color).setRGB(st.head[0], st.head[1], st.head[2]);
    (u.uTail.value as THREE.Color).setRGB(st.tail[0], st.tail[1], st.tail[2]);
    u.uOpacity.value = st.opacity;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (this.frozenAt === null) this.map.triggerRepaint();
  }
}
