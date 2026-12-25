// The rivers round the place as thin ribbons with lights moving downstream, and the basin outline as a dashed
// ribbon that fades out. One mesh, one material, one draw call: the pulses are a function of the clip's clock in
// the shader (animSeconds: the frame's own time in an export), nothing is rebuilt or uploaded per frame. The lines
// stand at their ground height times the terrain's exaggeration (flat without a terrain) and are drawn over the
// relief (no depth test: a river behind a ridge shows through it). Drawn on the flat map and on the globe
// projection alike (the vertex shader places each point by either, and mixes the two while MapLibre turns one into
// the other). NOT SEEN ON A SCREEN YET (written without a browser).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { basinAlpha, buildRibbons, metresPerPixel, riverClock, riversAlpha, type RiverPulsesLook, type RiversData } from '../core/river-pulses';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute vec3 aSphere; attribute vec2 aSide; attribute float aAcross; attribute float aD; attribute float aW; attribute float aBasin;
uniform float uScale; uniform float uExag; uniform float uGlobe; uniform mat4 uFlatMatrix; uniform mat4 uGlobeMatrix; uniform vec4 uHorizon;
varying float vAcross; varying float vD; varying float vBasin; varying float vHidden;
const float EARTH_M = 6371008.8;
void main() {
  vAcross = aAcross; vD = aD; vBasin = aBasin; vHidden = 0.0;
  // the ribbon a pixel wider each side than its line: the edge is smoothed inside it
  float halfM = (aW * 0.5 + 1.0) * uScale * aAcross;
  float lift = position.z * uExag;
  // the flat map: local metres round the place (x east, y north)
  vec4 onMap = uFlatMatrix * vec4(position.xy + aSide * halfM, lift, 1.0);
  if (uGlobe <= 0.01) { gl_Position = onMap; return; }
  // the globe: the same point on the unit sphere, moved along its east and north by the same metres, lifted by its height
  vec3 east = normalize(vec3(aSphere.z, 0.0, -aSphere.x));
  vec3 north = cross(aSphere, east);
  vec3 p = (aSphere + (east * aSide.x + north * aSide.y) * (halfM / EARTH_M)) * (1.0 + lift / EARTH_M);
  vec4 onGlobe = uGlobeMatrix * vec4(p, 1.0);
  // behind the planet's horizon: not drawn
  vHidden = dot(p, uHorizon.xyz) + uHorizon.w < 0.0 ? 1.0 : 0.0;
  // between the two (MapLibre turns the globe into the flat map from zoom 11 to 12): mixed in clip space, as its own layers
  gl_Position = vec4(mix(onMap.xy, onGlobe.xy, uGlobe), 0.0, mix(onMap.w, onGlobe.w, uGlobe));
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform float uTime; uniform float uSpacing; uniform float uSpeed; uniform float uPulse; uniform float uMotion;
uniform float uRivers; uniform float uBasin; uniform float uDash; uniform float uGap;
uniform vec3 uColor; uniform vec3 uPulseColor; uniform vec3 uBasinColor;
varying float vAcross; varying float vD; varying float vBasin; varying float vHidden;
void main() {
  if (vHidden > 0.5) discard;
  float core = 1.0 - smoothstep(0.55, 1.0, abs(vAcross));
  vec3 col; float a;
  if (vBasin > 0.5) {
    float f = fract(vD / (uDash + uGap));
    float edge = 0.04;
    float on = smoothstep(0.0, edge, f) * (1.0 - smoothstep(uDash / (uDash + uGap) - edge, uDash / (uDash + uGap), f));
    col = uBasinColor; a = core * on * uBasin;
  } else {
    // one pulse every uSpacing metres, moving towards a smaller distance to the outlet: downstream
    float f = fract((vD + uTime * uSpeed) / uSpacing);
    float pulse = uMotion * smoothstep(0.78, 0.97, f) * (1.0 - smoothstep(0.97, 1.0, f));
    col = mix(uColor, uPulseColor, uPulse * pulse);
    a = core * uRivers * (0.62 + 0.38 * (uMotion > 0.5 ? pulse : 1.0));
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
}`;

/** A CSS colour as the shader writes it: this shader puts its colour on the canvas as it is, so the colour is set
 *  without the linear conversion Color.set does (three/maquette-layer.ts). */
const asIs = (target: THREE.Color, css: string) => target.setStyle(css, THREE.LinearSRGBColorSpace);

export class RiverPulsesLayer implements CustomLayerInterface {
  readonly id = 'three:river-pulses';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private uniforms = {
    uScale: { value: 1 }, uExag: { value: 0 }, uGlobe: { value: 0 }, uFlatMatrix: { value: new THREE.Matrix4() }, uGlobeMatrix: { value: new THREE.Matrix4() }, uHorizon: { value: new THREE.Vector4() }, uTime: { value: 0 }, uSpacing: { value: 6000 }, uSpeed: { value: 2600 }, uPulse: { value: 0.8 }, uMotion: { value: 1 },
    uRivers: { value: 0 }, uBasin: { value: 0 }, uDash: { value: 1400 }, uGap: { value: 1000 },
    uColor: { value: new THREE.Color() }, uPulseColor: { value: new THREE.Color() }, uBasinColor: { value: new THREE.Color() },
  };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  private started = 0;
  private still = prefersReducedMotion();
  /** What the geometry was built for (the look's values that shape it): rebuilt only when it changes. */
  private built = '';

  private data: RiversData;
  private centre: [number, number];
  private look: RiverPulsesLook;

  constructor(data: RiversData, centre: [number, number], look: RiverPulsesLook) { this.data = data; this.centre = centre; this.look = look; }

  setLook(look: RiverPulsesLook) { this.look = look; this.build(); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    this.started = animSeconds();
    this.build();
    this.onMove(); this.onTerrain();
    map.on('move', this.onMove);
    map.on('terrain', this.onTerrain);
  }

  onRemove() {
    this.map?.off('move', this.onMove); this.map?.off('terrain', this.onTerrain);
    this.dropMesh(); this.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  /** The px widths in ground metres at the view's centre: read when the camera moves, never in render. */
  private onMove = () => { const m = this.map; if (m) this.uniforms.uScale.value = metresPerPixel(m.getZoom(), m.getCenter().lat); };
  private onTerrain = () => { this.uniforms.uExag.value = this.map?.getTerrain()?.exaggeration ?? 0; this.map?.triggerRepaint(); };

  private dropMesh() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; } this.built = ''; }

  private build() {
    const look = this.look, u = this.uniforms;
    u.uSpacing.value = look.spacing > 0 ? look.spacing : 1; u.uSpeed.value = look.speed; u.uPulse.value = look.pulse;
    u.uMotion.value = this.still || look.spacing <= 0 ? 0 : 1;
    u.uDash.value = Math.max(1, look.basinDash); u.uGap.value = Math.max(0, look.basinGap);
    asIs(u.uColor.value, look.color); asIs(u.uPulseColor.value, look.pulseColor); asIs(u.uBasinColor.value, look.basinColor);
    const key = [look.spacing, look.tributariesOnly, look.basin, look.basinWidth, look.widthMain, look.widthRiver, look.widthCanal, look.widthStream].join('|');
    if (key === this.built && this.mesh) return;
    this.dropMesh();
    const r = buildRibbons(this.data, look, localFrame(this.centre, this.origin));
    if (!r.segments) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(r.position, 3));
    g.setAttribute('aSphere', new THREE.BufferAttribute(r.sphere, 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(r.side, 2));
    g.setAttribute('aAcross', new THREE.BufferAttribute(r.across, 1));
    g.setAttribute('aD', new THREE.BufferAttribute(r.d, 1));
    g.setAttribute('aW', new THREE.BufferAttribute(r.width, 1));
    g.setAttribute('aBasin', new THREE.BufferAttribute(r.basin, 1));
    g.setIndex(new THREE.BufferAttribute(r.index, 1));
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.built = key;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    // the clip's own clock for the step when a clip plays (core/river-pulses.ts riverClockAt), else the layer's
    const t = this.still ? 0 : riverClock() ?? Math.max(0, animSeconds() - this.started), u = this.uniforms, data = args.defaultProjectionData;
    // The projection (the story's river frame is on the globe projection, zoom 9.6 to 11.4): flat, the layer's
    // metres through the map's matrix; on the globe, the unit sphere through the globe's matrix, the flat one the
    // fallback it turns into. Written into the uniforms' own matrices: nothing is allocated here.
    const globe = data.projectionTransition;
    u.uGlobe.value = globe;
    u.uFlatMatrix.value.fromArray((globe > 0.01 ? data.fallbackMatrix : data.mainMatrix) as unknown as ArrayLike<number>).multiply(this.origin);
    if (globe > 0.01) { u.uGlobeMatrix.value.fromArray(data.mainMatrix as unknown as ArrayLike<number>); u.uHorizon.value.fromArray(data.clippingPlane as unknown as ArrayLike<number>); }
    u.uTime.value = t;
    u.uRivers.value = this.look.opacity * riversAlpha(t, this.look, this.still);
    u.uBasin.value = basinAlpha(t, this.look, this.still);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.still) this.map?.triggerRepaint();
  }
}
