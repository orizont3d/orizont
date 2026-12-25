// Eye-Dome Lighting for a point cloud drawn in the map's context: the shading that gives a cloud its volume, a dark rim
// wherever a point stands in front of its neighbors on the screen. After Christian Boucheny's EDL (CloudCompare's
// qEDL plugin) as Potree uses it (potree.org, src/materials/shaders/edl.fs, Copyright (c) 2011-2020 Markus Schuetz,
// BSD-2-Clause; the notice and the license are in THIRD_PARTY.md): the response of a pixel is the mean, over 8
// neighbors at `radius` pixels, of how much farther they are (in log2 of the depth); the color is multiplied by
// exp(-response x 300 x strength). Here, on the map's SHARED renderer (no second renderer, no second context):
//   1. the points are drawn into a render target of the drawing buffer's size, with a depth texture;
//   2. one full-screen triangle draws them onto the map's own framebuffer, shaded, writing their depth back
//      (gl_FragDepth), so the map's 3D objects and the points still hide each other.
// The linear depth is the clip w, read back from the depth texture through the frame's own matrix (its z and w rows:
// ndc z = -A + B / w for a perspective). Pure function of the frame: deterministic.
import * as THREE from 'three';

/** A and B of ndc z = -A + B / w, from a column-major scene-to-clip matrix (projection x view x model, the model and
 *  view affine): the z row is -A times the w row plus B on the last column. Pure (tested). */
export function depthTerms(m: ArrayLike<number>): { A: number; B: number } {
  let j = 0;
  for (let c = 1; c < 3; c++) if (Math.abs(m[c * 4 + 3]) > Math.abs(m[j * 4 + 3])) j = c;
  const A = -m[j * 4 + 2] / m[j * 4 + 3];
  return { A, B: m[14] + A * m[15] };
}

const NEIGHBOURS = Array.from({ length: 8 }, (_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)));

const VERT = /* glsl */ `
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = /* glsl */ `
uniform sampler2D uColor; uniform sampler2D uDepth; uniform vec2 uTexel; uniform float uRadius; uniform float uStrength;
uniform float uA; uniform float uB; uniform vec2 uN[8]; uniform float uOpacity; uniform float uThresh;
in vec2 vUv;
layout(location = 0) out highp vec4 outColor;
float logDepth(float d) { return log2(max(uB / (d * 2.0 - 1.0 + uA), 1e-6)); }
void main() {
  float d = texture(uDepth, vUv).r;
  if (d >= 1.0) discard;
  float ld = logDepth(d), sum = 0.0;
  for (int i = 0; i < 8; i++) {
    float nd = texture(uDepth, vUv + uTexel * uRadius * uN[i]).r;
    // A step in depth under uThresh (log2) is the surface's own slope seen at a grazing angle (the far ground, a
    // wall), not an edge: it casts no rim, so no grid of dark lines; building edges are far above it
    if (nd < 1.0) sum += max(0.0, ld - logDepth(nd) - uThresh);
  }
  float shade = exp(-(sum / 8.0) * 300.0 * uStrength);
  vec4 c = texture(uColor, vUv);
  outColor = vec4(c.rgb * shade, uOpacity);
  gl_FragDepth = d;
}`;

export class EdlPass {
  private rt?: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.Camera();
  readonly material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: true, depthWrite: true, depthFunc: THREE.LessEqualDepth, transparent: true,
      uniforms: { uColor: { value: null }, uDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1.4 }, uStrength: { value: 0.4 }, uA: { value: 1 }, uB: { value: 1 }, uN: { value: NEIGHBOURS }, uOpacity: { value: 1 }, uThresh: { value: 0 } },
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g, this.material);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Draws `scene` with `camera` through the EDL onto the framebuffer bound now (the map's), at its viewport. */
  render(renderer: THREE.WebGLRenderer, gl: WebGL2RenderingContext | WebGLRenderingContext, scene: THREE.Scene, camera: THREE.Camera, clip: THREE.Matrix4, o: { strength: number; radius: number; opacity: number; overMap?: boolean; threshold?: number }) {
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, vp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    // a lost context answers null: nothing to draw (the map reports the loss)
    if (!vp || gl.isContextLost()) return;
    const w = vp[2], h = vp[3];
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) {
      this.rt?.dispose();
      const dt = new THREE.DepthTexture(w, h);
      dt.type = THREE.UnsignedIntType;
      this.rt = new THREE.WebGLRenderTarget(w, h, { depthTexture: dt, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    }
    renderer.resetState();
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(cc, ca);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    renderer.resetState();
    const u = this.material.uniforms, { A, B } = depthTerms(clip.elements);
    u.uColor.value = this.rt.texture; u.uDepth.value = this.rt.depthTexture;
    (u.uTexel.value as THREE.Vector2).set(1 / w, 1 / h);
    // over the map: the cloud drawn over the relief it stands on, never cut by the terrain's mesh where it is coarser
    // than the cloud's own ground (river banks); the cloud's own depth still orders its points
    this.material.depthTest = !o.overMap;
    u.uThresh.value = o.threshold ?? 0;
    u.uRadius.value = o.radius; u.uStrength.value = o.strength; u.uA.value = A; u.uB.value = B; u.uOpacity.value = o.opacity;
    renderer.render(this.quadScene, this.quadCam);
  }

  dispose() { this.rt?.dispose(); this.quad.geometry.dispose(); this.material.dispose(); }
}
