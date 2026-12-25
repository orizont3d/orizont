// The toothpick flag in the heart of the cabbage, in the scene of the taste layer (its group, its local meters, z
// up). A lathe-turned toothpick in wood and a paper flag whose two lines are drawn once on a canvas (Fraunces 600,
// the page's own face; redrawn when the face arrives). The paper's wave is computed on the CPU from the clip's
// seconds (core flagOffset), so Play and the export draw the same frame. The colors are written as they are (sRGB)
// straight to the frame; the only light is the paper's own folds, a few percent.
import * as THREE from 'three';
import { flagAxes, flagLayout, flagOffset, flagState, type FlagLook, type FlagState } from '../core/toothpick-flag';
import { WINDOW_GLSL } from '../core/taste-scene';
import type { SceneFrame, SceneLight } from './spice-grains';

const STICK_VERT = /* glsl */ `
varying vec3 vN;
void main() { vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const STICK_FRAG = /* glsl */ `
uniform vec3 uWood; uniform vec3 uShade; uniform vec2 uLit;
varying vec3 vN;
void main() { float k = 0.5 + 0.5 * dot(normalize(vN.xy + 1e-5), uLit); gl_FragColor = vec4(mix(uShade, uWood, smoothstep(0.15, 0.85, k)), 1.0); }`;
const FLAG_VERT = /* glsl */ `
attribute float aShade;
uniform float uGobo; uniform float uBarDim; uniform vec3 uDisc;
varying vec2 vUv; varying float vShade;
${WINDOW_GLSL}
void main() {
  // the scene's one light: the window's frame shades the paper where its bars pass, at the paper's own height
  vUv = uv; vShade = aShade * (uGobo > 0.5 ? mix(uBarDim, 1.0, windowAt(position.xy - uDisc.xy, position.z)) : 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FLAG_FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uDim;
varying vec2 vUv; varying float vShade;
void main() {
  // a sharper level than the frame's own asks for: the two names stay crisp when the paper is small in the frame
  gl_FragColor = vec4(texture2D(uMap, vUv, -0.75).rgb * vShade * uDim, 1.0);
}`;

export interface FlagEnv {
  /** The leaf's height (m) under the toothpick at this frame. */
  baseZ?: number;
  /** The viewer's heading (the map's bearing, degrees), to keep the paper facing the camera; absent: the look's own. */
  bearing?: number;
  still?: boolean;
  /** When the last leaf stands (s into the step), for a flag whose `at` is -1. */
  leavesEnd?: number;
}
export interface ToothpickFlag {
  readonly group: THREE.Group;
  /** The flag at a state (core/toothpick-flag.ts flagState, as core/taste-relief.ts tasteReliefState gives it). */
  set(s: FlagState, env?: FlagEnv): void;
  /** The same from the step's own seconds on the clip's clock. */
  update(u: number, env?: FlagEnv): void;
  /** The viewer's heading for this frame (the map's bearing, degrees): the paper flies to the viewer's right, its
   *  lettering toward the viewer, at any orbit (seen from behind it would read mirrored). */
  face(bearing: number): void;
  setLook(look: FlagLook): void;
  dispose(): void;
}

const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const SEG_A = 28, SEG_B = 10;

/** The paper's canvas: cream, a hem where it wraps the toothpick, an ink hairline, the two names in the ink. */
export function drawFlagCanvas(c: HTMLCanvasElement, look: FlagLook): void {
  const W = 2048, H = Math.max(64, Math.round((W * look.flag[1]) / look.flag[0])), x = c.getContext('2d');
  c.width = W; c.height = H;
  if (!x) return;
  const face = (px: number) => `${look.weight} ${px.toFixed(1)}px ${look.font}`;
  const lay = flagLayout(W, H, (px, i) => { x.font = face(px); return x.measureText(look.lines[i]).width; }, look.lines);
  x.fillStyle = look.paper; x.fillRect(0, 0, W, H);
  // the hem: the paper folded around the wood, a touch darker, its edge a fine ink line
  x.fillStyle = 'rgba(43, 58, 66, 0.07)'; x.fillRect(0, 0, lay.hem, H);
  x.strokeStyle = look.ink; x.globalAlpha = 0.35; x.lineWidth = 4; x.beginPath(); x.moveTo(lay.hem, 0); x.lineTo(lay.hem, H); x.stroke();
  x.globalAlpha = 1; x.lineWidth = 12; x.strokeRect(6, 6, W - 12, H - 12);
  x.fillStyle = look.ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  look.lines.forEach((line, i) => { x.font = face(lay.size[i]); x.fillText(line, lay.x, lay.y[i] + 0.04 * lay.size[i]); });
}

/** The flag at `at` (lng, lat: the density's peak), added to `group`. */
export function buildToothpickFlag(group: THREE.Group, frame: SceneFrame, at: [number, number], lookIn: FlagLook, light?: SceneLight): ToothpickFlag {
  let look = lookIn, last: FlagState = { up: 0, unfurl: 0, t: 0 }, lastEnv: FlagEnv | undefined, key = '', disposed = false;
  const own = new THREE.Group();
  const gobo: SceneLight = light ?? { uGobo: { value: 0 }, uBarDim: { value: 1 }, uDisc: { value: new THREE.Vector3() }, uWinA: { value: new THREE.Vector4() }, uWinB: { value: new THREE.Vector4() }, uWinC: { value: new THREE.Vector4() }, uWinD: { value: new THREE.Vector4() } };
  own.name = 'toothpick-flag'; own.visible = false;
  const [x0, y0] = frame.toLocal(...(look.lngLat ?? at));
  // the toothpick: a unit lathe (radius 1, length 1, pointed at both ends), scaled to the look
  const profile = [[0, 0], [0.55, 0.035], [1, 0.1], [1, 0.9], [0.55, 0.965], [0, 1]].map(([r, z]) => new THREE.Vector2(r, z));
  const stickGeom = new THREE.LatheGeometry(profile, 10).rotateX(Math.PI / 2);
  const stickMat = new THREE.ShaderMaterial({ vertexShader: STICK_VERT, fragmentShader: STICK_FRAG, uniforms: { uWood: { value: new THREE.Vector3() }, uShade: { value: new THREE.Vector3() }, uLit: { value: new THREE.Vector2(-0.64, 0.77) } } });
  const stick = new THREE.Mesh(stickGeom, stickMat);
  // the paper: a grid of points moved every frame
  const nv = (SEG_A + 1) * (SEG_B + 1), pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), shade = new Float32Array(nv).fill(1), idx: number[] = [];
  for (let j = 0; j <= SEG_B; j++) for (let i = 0; i <= SEG_A; i++) { const k = j * (SEG_A + 1) + i; uv[k * 2] = i / SEG_A; uv[k * 2 + 1] = 1 - j / SEG_B; }
  for (let j = 0; j < SEG_B; j++) for (let i = 0; i < SEG_A; i++) { const a = j * (SEG_A + 1) + i, b = a + 1, c = a + SEG_A + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const flagGeom = new THREE.BufferGeometry();
  flagGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  flagGeom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  flagGeom.setAttribute('aShade', new THREE.BufferAttribute(shade, 1).setUsage(THREE.DynamicDrawUsage));
  flagGeom.setIndex(idx);
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const tex = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (tex) { tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 16; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; }
  const flagMat = new THREE.ShaderMaterial({ vertexShader: FLAG_VERT, fragmentShader: FLAG_FRAG, uniforms: { ...gobo, uMap: { value: tex }, uDim: { value: 1 } }, side: THREE.DoubleSide });
  const paper = new THREE.Mesh(flagGeom, flagMat);
  // the paper's thickness: the same sheet once more, `thick` m behind the first and a little lower, in its own shade
  // (its edge shows under and beside the lettered sheet, as a paper's edge and its soft shadow do)
  const backMat = new THREE.ShaderMaterial({ vertexShader: FLAG_VERT, fragmentShader: FLAG_FRAG, uniforms: { ...gobo, uMap: { value: tex }, uDim: { value: 0.74 } }, side: THREE.DoubleSide });
  const back = new THREE.Mesh(flagGeom, backMat);
  for (const m of [stick, back, paper]) { m.frustumCulled = false; m.renderOrder = m === back ? 6.9 : 7; own.add(m); }
  group.add(own);

  const paint = (force = false) => {
    stickMat.uniforms.uWood.value.set(...rgb(look.wood)); stickMat.uniforms.uShade.value.set(...rgb(look.woodShade));
    const k = JSON.stringify([look.lines, look.font, look.weight, look.flag, look.paper, look.ink]);
    if (!canvas || !tex || (k === key && !force)) return;
    key = k;
    drawFlagCanvas(canvas, look); tex.needsUpdate = true;
    // the face may arrive after the first draw: once it is in, the paper is drawn again with it
    const face = `${look.weight} 48px ${look.font}`, fonts = (document as Document & { fonts?: { check(f: string): boolean; load(f: string, text?: string): Promise<unknown> } }).fonts;
    if (!force && fonts && !fonts.check(face)) void fonts.load(face, look.lines.join(' ')).then(() => { if (!disposed && key === k) paint(true); }).catch(() => undefined);
  };
  const set = (s: FlagState, env?: FlagEnv) => {
    last = s; lastEnv = env;
    own.visible = look.enabled && s.up > 0.001;
    if (!own.visible) return;
    const base = env?.baseZ ?? 0, { along, normal } = flagAxes(env?.bearing ?? look.bearing), [W, H] = look.flag;
    // the toothpick grows out of the heart: a tenth of it stays in the leaf
    const len = look.stick * 1.1 * s.up, foot = base - 0.1 * look.stick * s.up, tip = foot + len;
    stick.position.set(x0, y0, foot); stick.scale.set(look.stickR, look.stickR, Math.max(1e-3, len));
    paper.visible = s.unfurl > 0.001; back.visible = paper.visible && look.thick > 0;
    back.position.set(normal[0] * look.thick, normal[1] * look.thick, -0.6 * look.thick);
    if (!paper.visible) return;
    const top = tip - 0.06 * look.stick * s.up, width = W * s.unfurl, da = 1 / SEG_A;
    for (let j = 0; j <= SEG_B; j++) for (let i = 0; i <= SEG_A; i++) {
      const k = j * (SEG_A + 1) + i, a = i / SEG_A, b = j / SEG_B, off = flagOffset(a, b, s.t, look) * s.unfurl;
      pos[k * 3] = x0 + along[0] * a * width + normal[0] * off; pos[k * 3 + 1] = y0 + along[1] * a * width + normal[1] * off; pos[k * 3 + 2] = top - b * H;
      // the fold's own shade, from the wave's slope along the paper: a few percent, the paper stays the paper
      const slope = ((flagOffset(a + da, b, s.t, look) - flagOffset(a - da, b, s.t, look)) * s.unfurl) / Math.max(1, 2 * da * width);
      // (and the toothpick's own soft shade on the paper beside it, deepest in the crease)
      shade[k] = (0.94 - 0.06 * Math.min(1, Math.max(-1, slope * 2.2))) * (1 - 0.13 * Math.exp(-(((a - 0.03) / 0.05) ** 2)));
    }
    flagGeom.getAttribute('position').needsUpdate = true; flagGeom.getAttribute('aShade').needsUpdate = true;
  };
  paint();
  return {
    group: own, set,
    update: (u, env) => set(flagState(look, u, env?.still, env?.leavesEnd), env),
    face: (bearing) => { if (Math.abs(bearing - (lastEnv?.bearing ?? look.bearing)) > 0.01) set(last, { ...lastEnv, bearing }); },
    setLook: (l) => { look = l; paint(); set(last, lastEnv); },
    dispose: () => { disposed = true; group.remove(own); stickGeom.dispose(); stickMat.dispose(); flagGeom.dispose(); flagMat.dispose(); backMat.dispose(); tex?.dispose(); },
  };
}
