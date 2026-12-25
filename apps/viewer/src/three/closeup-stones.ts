// The relief is a height field: the view ray is marched into it (parallax), the normal comes from it, the sun's shadow
// is marched over it (the contact shadows in the joints) and the sky's fill is shut out of the joints. The paving goes
// on to the horizon. One full-frame pass on a renderer of its own; the camera is the clip's (CloseupPose), the light
// comes from core/closeup-light.ts alone, the stones from core/closeup.ts stoneLayout (the same on every machine).
// Nothing here reads a clock: a frame is a function of its camera and its light. Illustrative, not mapped.
import * as THREE from 'three';
import { SETT_M, STONES, stoneLayout, type CloseupLook, type CloseupPose } from '../core/closeup';
import type { CloseupLight } from '../core/closeup-light';

const VERT = /* glsl */ `
varying vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vNdc;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uFwd;
uniform vec2 uTan;
uniform vec2 uShift;
uniform vec2 uPhase;
uniform float uSett;
uniform float uN;
uniform sampler2D uA;
uniform sampler2D uB;
uniform sampler2D uC;
uniform vec3 uBase;
uniform vec3 uJoint;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform float uSun;
uniform float uSky;
uniform float uPixAngle;

const float GAP = ${STONES.gap.toFixed(4)};
const float INSET = ${STONES.inset.toFixed(4)};
const float TURN = ${STONES.turn.toFixed(4)};
const float TILT = ${STONES.tilt.toFixed(5)};
const float LIFT = ${STONES.lift.toFixed(5)};
const float DOME = 0.0012;
const float EDGE = 0.10;
const float DROP = 0.0035;
const float DEPTH = 0.0080;
const float ZTOP = 0.0115;
const float ZBOT = -0.0120;
const int STEPS = 30;
const int SHADOW_STEPS = 10;
const float PI = 3.14159265;

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.7; a *= 0.5; }
  return s;
}

// the rows wander a little (a few millimetres over half a metre), as laid by hand
vec2 warp(vec2 P) { return P + 0.012 * (vec2(vnoise(P * 2.1 + 3.7), vnoise(P * 2.1 + 41.3)) - 0.5); }

// the sett's cell of a point: rows of uSett, every other row moved half a sett (the mapped paving's own grid)
void cellOf(vec2 P, out vec2 id, out vec2 f) {
  vec2 q = P / uSett;
  float row = floor(q.y);
  q.x += mod(row, 2.0) * 0.5;
  id = floor(q);
  f = q - id;
}
vec4 texel(sampler2D t, vec2 id) { return texture2D(t, (mod(id, uN) + 0.5) / uN); }

// the signed distance to the sett's outline (cell units, negative inside); o: the place from its centre
float stoneD(vec2 f, vec4 A, vec4 B, out vec2 o) {
  vec2 lo = vec2(GAP) + A.xz * INSET, hi = vec2(1.0 - GAP) - A.yw * INSET;
  vec2 c = (lo + hi) * 0.5, hs = (hi - lo) * 0.5 * 0.97;
  float a = (B.w * 2.0 - 1.0) * TURN, ca = cos(a), sa = sin(a);
  o = f - c;
  vec2 p = vec2(ca * o.x + sa * o.y, -sa * o.x + ca * o.y);
  float r = 0.07 + 0.09 * A.x * A.w + 0.04 * A.y;
  vec2 q = abs(p) - hs + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// a cracked sett's crack: the distance (cell units) from a wavering line through the sett, by its direction
float crackLine(vec2 o, vec2 id, float cw) {
  float ang = cw * PI;
  vec2 n = vec2(cos(ang), sin(ang));
  float along = dot(o, vec2(-n.y, n.x));
  return abs(dot(o, n) + 0.05 * (vnoise(vec2(along * 9.0, id.x * 7.3 + id.y * 3.1)) - 0.5) + 0.012 * (vnoise(vec2(along * 60.0, id.y)) - 0.5));
}

// the paving's height in metres at a ground point (0 = the setts' nominal top, the joints' sand ~7 mm under it)
float heightAt(vec2 Pw) {
  vec2 P = warp(Pw), id, f, o;
  cellOf(P, id, f);
  vec4 A = texel(uA, id), B = texel(uB, id);
  float d = stoneD(f, A, B, o) + (vnoise(P * 110.0) - 0.5) * 0.034;
  float top = (B.z * 2.0 - 1.0) * LIFT + dot((B.xy * 2.0 - 1.0) * TILT, o * 2.0) - DOME * dot(o, o) * 4.0;
  float cw = texel(uC, id).w;
  // the crack is a groove a millimetre deep, so it takes the light and the shadow as the joints do
  if (cw > 0.002) top -= 0.0011 * (1.0 - smoothstep(0.002, 0.012, crackLine(o, id, cw)));
  float t = clamp(-d / EDGE, 0.0, 1.0);
  float shoulder = -DROP * (1.0 - sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t))));
  float sand = -DEPTH + (vnoise(P * 420.0) - 0.5) * 0.0016 + (vnoise(P * 55.0) - 0.5) * 0.0030;
  return mix(top + shoulder, sand, smoothstep(-0.030, 0.034, d));
}

// the sun's share at a surface point: a short march over the height field towards the sun (the joints' shadows)
float sunShare(vec2 p, float h) {
  float horiz = length(uSunDir.xy);
  if (uSun <= 0.0 || uSunDir.z <= 0.0) return 0.0;
  if (horiz < 1e-4) return 1.0;
  vec2 dir = uSunDir.xy / horiz;
  float rise = uSunDir.z / horiz, occ = 0.0;
  for (int i = 1; i <= SHADOW_STEPS; i++) {
    float s = 0.0017 * float(i);
    float over = heightAt(p + dir * s) - (h + 0.0003 + s * rise);
    occ = max(occ, over / (0.0005 + s * 0.06));
  }
  return 1.0 - clamp(occ, 0.0, 1.0);
}

void main() {
  vec2 a = vNdc * uTan + uShift;
  vec3 rd = normalize(uFwd + a.x * uRight + a.y * uUp);
  vec3 mean = mix(uBase, uJoint, 0.2);
  if (rd.z > -0.03) { gl_FragColor = vec4(mean, 1.0); return; }
  float tHit = -uEye.z / rd.z;
  vec2 p0 = uEye.xy + rd.xy * tHit + uPhase;
  // a pixel's size on the ground here (metres): the detail is put away as it gets under a pixel
  float fp = tHit * uPixAngle / sqrt(max(0.1, -rd.z));
  float detail = 1.0 - smoothstep(0.022, 0.075, fp);
  float fine = 1.0 - smoothstep(0.0007, 0.0040, fp);

  // the view ray marched into the relief (parallax): from over the highest sett down to under the sand
  vec2 slope = rd.xy / rd.z;
  float sl = length(slope);
  if (sl > 4.0) slope *= 4.0 / sl;
  slope *= detail;
  float dz = (ZTOP - ZBOT) / float(STEPS), z = ZTOP, pz = ZTOP;
  for (int i = 0; i < STEPS; i++) {
    if (z <= heightAt(p0 + slope * z)) break;
    pz = z; z -= dz;
  }
  // the crossing narrowed between the last step above and the first under (no stair steps on the setts' shoulders)
  for (int i = 0; i < 6; i++) {
    float mid = 0.5 * (z + pz);
    if (mid <= heightAt(p0 + slope * mid)) z = mid; else pz = mid;
  }
  vec2 pw = p0 + slope * (0.5 * (z + pz));

  // the surface here: its cell, its sett, its height and normal
  vec2 P = warp(pw), id, f, o;
  cellOf(P, id, f);
  vec4 A = texel(uA, id), B = texel(uB, id), C = texel(uC, id);
  float d = stoneD(f, A, B, o) + (vnoise(P * 110.0) - 0.5) * 0.034;
  float joint = smoothstep(-0.004, 0.030, d);
  float hz = heightAt(pw);
  float e = max(0.0004, fp * 0.8);
  vec3 N = normalize(vec3(-(heightAt(pw + vec2(e, 0.0)) - hz) / e, -(heightAt(pw + vec2(0.0, e)) - hz) / e, 1.0));

  // granite: a mosaic of grains ~2 mm across (feldspar pale and warm, quartz grey, mica dark)
  vec2 gp = P / 0.0016 + 0.9 * (vec2(vnoise(P * 190.0), vnoise(P * 190.0 + 57.0)) - 0.5), gi = floor(gp), gf = gp - gi, gid = gi;
  float f1 = 9.0, f2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y));
    vec2 q = c + 0.15 + 0.7 * hash22(gi + c) - gf;
    float dd = dot(q, q);
    if (dd < f1) { f2 = f1; f1 = dd; gid = gi + c; } else if (dd < f2) { f2 = dd; }
  }
  float gr = hash12(gid + 7.3), gv = hash12(gid + 91.7);
  float mica = step(0.93, gr);
  vec3 mineral = gr < 0.58 ? vec3(1.12, 1.10, 1.06) * (0.93 + 0.14 * gv) : gr < 0.93 ? vec3(0.88, 0.89, 0.91) * (0.90 + 0.18 * gv) : vec3(0.46, 0.45, 0.44) * (0.80 + 0.5 * gv);
  float edgeG = smoothstep(0.0, 0.06, sqrt(f2) - sqrt(f1));
  mineral = mix(vec3(0.96), mineral, 0.30 + 0.55 * edgeG);
  float polish = C.z * smoothstep(-0.06, -0.30, d) * (1.0 - joint);

  vec3 stone = uBase * (0.86 + 0.26 * C.x) * mix(vec3(0.96, 1.0, 1.05), vec3(1.03, 1.0, 0.96), C.y);
  stone *= mix(vec3(0.96), mineral, fine);
  stone *= 0.90 + 0.20 * fbm(P * 85.0);
  stone *= 1.0 - 0.07 * polish;
  // stains: pale (lime, salt) and dark (damp, oil), wide and soft, and the one by the anchor
  float st = fbm(P * 4.6 + 9.1);
  float pale = smoothstep(0.60, 0.74, st) + (1.0 - smoothstep(0.035, 0.085, length(P - uPhase - vec2(-0.12, 0.05)) + 0.05 * (fbm(P * 38.0) - 0.5)));
  stone = mix(stone, stone * 1.22 + 0.035, 0.75 * clamp(pale, 0.0, 1.0) * (0.60 + 0.40 * vnoise(P * 310.0)));
  stone *= 1.0 - 0.26 * smoothstep(0.36, 0.22, st);
  // a fine crack across a few setts
  if (C.w > 0.002) {
    float dl = crackLine(o, id, C.w);
    float crack = (1.0 - smoothstep(0.003, 0.010, dl)) * smoothstep(0.0, -0.03, d) * fine;
    stone *= 1.0 - 0.72 * crack;
  }
  // dirt creeping up the shoulders
  float dirt = smoothstep(-0.15, 0.0, d) * (0.35 + 0.65 * vnoise(P * 130.0));
  stone = mix(stone, uJoint * 1.05, 0.42 * dirt);

  // the joints: dark sand and soil, a few pale grains
  vec3 sand = uJoint * vec3(1.03, 1.0, 0.93) * (0.50 + 0.55 * vnoise(P * 700.0));
  sand += fine * 0.16 * step(0.94, hash12(floor(P * 900.0)));
  vec3 col = mix(stone, sand, joint);
  // a little moss in the joints and on their edges, in patches (and by the anchor)
  float mossy = fbm(P * 6.5 + 31.0) + 0.30 * exp(-dot(P - uPhase - vec2(0.03, -0.10), P - uPhase - vec2(0.03, -0.10)) / 0.006);
  float moss = smoothstep(0.60, 0.74, mossy) * smoothstep(-0.035, 0.02, d) * (0.45 + 0.55 * vnoise(P * 340.0));
  col = mix(col, mix(vec3(0.27, 0.33, 0.17), vec3(0.42, 0.45, 0.24), vnoise(P * 520.0)), 0.7 * moss);

  // the fine roughness of the surface (sawn and worn granite; the sand grainier), in the normal alone
  float rough = mix(mix(0.30, 0.07, polish), 0.55, joint) * fine;
  N = normalize(N + vec3((vec2(vnoise(P * 1500.0 + 13.0), vnoise(P * 1500.0 + 71.0)) - 0.5) * rough, 0.0));

  // the light (linear): the sun with its marched shadow, the sky's fill shut out of the joints
  vec3 L = uSunDir, V = -rd;
  float ndl = max(dot(N, L), 0.0);
  float sh = sunShare(pw, hz);
  float lit = sh * ndl;
  float ao = mix(0.30, 1.0, smoothstep(-DEPTH, 0.0010, hz)) * (0.78 + 0.22 * smoothstep(0.02, -0.10, d));
  vec3 sunL = uSunCol * uSun * lit, skyL = uSkyCol * uSky * ao * (0.6 + 0.4 * N.z);
  // the light a flat, open stone would get: the picture's mean stays the stone's own colour (the map's paving is unlit)
  float flatLight = max(1e-3, uSun * max(uSunDir.z, 0.0) + uSky);
  vec3 lin = pow(col, vec3(2.2)) * (sunL + skyL) / flatLight * 1.06;
  // the worn tops' sheen, the quartz's, and the mica flakes' glints (each flake its own facet)
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float gloss = (1.0 - joint) * (0.015 + 0.07 * polish + 0.03 * step(0.55, gr) * (1.0 - mica) * fine);
  float spec = pow(ndh, mix(18.0, 70.0, polish)) * gloss;
  vec2 fl = hash22(gid + 3.1) - 0.5;
  vec3 Nf = normalize(N + vec3(fl * 1.1, 0.0));
  float glint = pow(max(dot(Nf, H), 0.0), 260.0) * mica * (1.0 - joint) * fine * 1.6;
  lin += uSunCol * uSun * step(1e-4, ndl) * sh * (spec + glint) / flatLight;
  lin += uSkyCol * uSky / flatLight * pow(1.0 - max(dot(N, V), 0.0), 5.0) * polish * 0.20;

  vec3 outc = pow(max(lin, 0.0), vec3(1.0 / 2.2));
  outc = mix(mean, outc, detail);
  outc += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(outc, 1.0);
}`;

/** The widest the scene is rendered (its pixels are costly: ~35 height samples each). */
const MAX_W = 2560;

const hexRaw = (hex: string) => new THREE.Color().setHex(parseInt(hex.slice(1), 16), THREE.LinearSRGBColorSpace);

export class CloseupStones {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private textures: THREE.DataTexture[];
  private material: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private size: [number, number] = [0, 0];

  constructor(look: CloseupLook) {
    const canvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    const l = stoneLayout(look.seed);
    this.textures = [l.a, l.b, l.c].map((data) => {
      const t = new THREE.DataTexture(data, l.n, l.n, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      return t;
    });
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        uEye: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() },
        uTan: { value: new THREE.Vector2() }, uShift: { value: new THREE.Vector2() }, uPhase: { value: new THREE.Vector2() },
        uSett: { value: SETT_M }, uN: { value: l.n }, uA: { value: this.textures[0] }, uB: { value: this.textures[1] }, uC: { value: this.textures[2] },
        // the colours as written (sRGB), as the mapped paving takes them: the shader does its own light in linear
        uBase: { value: hexRaw(look.color) }, uJoint: { value: hexRaw(look.joint) },
        uSunDir: { value: new THREE.Vector3(0, 0, 1) }, uSunCol: { value: new THREE.Vector3(1, 1, 1) }, uSkyCol: { value: new THREE.Vector3(1, 1, 1) },
        uSun: { value: 1 }, uSky: { value: 0.5 }, uPixAngle: { value: 0.001 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    // the shader compiled now, not on the hand-over's first frame
    this.renderer.setSize(8, 8, false);
    this.renderer.compile(this.scene, this.camera);
  }

  /** One frame: the scene for a pose and a light, `w` x `h` frame pixels at `dpr`; the canvas to lay over the map. */
  render(pose: CloseupPose, light: CloseupLight, phase: [number, number], w: number, h: number, dpr = 1): HTMLCanvasElement {
    const k = Math.min(dpr, MAX_W / w), pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k));
    if (this.size[0] !== pw || this.size[1] !== ph) { this.renderer.setSize(pw, ph, false); this.size = [pw, ph]; }
    const u = this.material.uniforms;
    u.uEye.value.fromArray(pose.eye); u.uRight.value.fromArray(pose.right); u.uUp.value.fromArray(pose.up); u.uFwd.value.fromArray(pose.fwd);
    u.uTan.value.fromArray(pose.tan); u.uShift.value.fromArray(pose.shift); u.uPhase.value.fromArray(phase);
    u.uSunDir.value.fromArray(light.dir); u.uSunCol.value.fromArray(light.sun); u.uSkyCol.value.fromArray(light.sky);
    u.uSun.value = light.sunStrength; u.uSky.value = light.skyStrength;
    u.uPixAngle.value = (2 * pose.tan[1]) / ph;
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  dispose() {
    for (const t of this.textures) t.dispose();
    this.mesh.geometry.dispose(); this.material.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
