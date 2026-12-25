// A picture of the world (plate carrée, the pipeline's world-relief step) drawn on the relief mesh
// (core/relief-mesh.ts) between two projections, with WebGL into a canvas of its own (made on the first frame that
// needs it, kept, sized to the frame), then laid on the overlay's 2D context under the morph's lines. The vertices
// are placed on the CPU by the morph's own `project` / `globePoint`, once per projection (a globe: once per view);
// the vertex shader only blends the two maps' places on the frame, the line the morph's strokes use
// (core/relief-mesh.ts blendOnFrame). On a globe's far side the mesh is held on the limb: the triangles all on the
// far side are drawn first, by the flat map's share (nothing on the finished globe); the rest, the near side to the
// limb, over them in full. Pure of time: the same arguments, the same picture. Without WebGL, without the picture
// (not loaded, missing) or in a test, nothing is drawn and `false` comes back: the morph then fills the land flat, as
// before. Play logs a warning once per reason.
import { dataUrl } from '@orizont3d/data/data';
import { isGlobe, type Centre, type Projection } from '@orizont3d/core/projection-morph';
import { reliefMesh, reliefPositions, type ReliefScreen } from '../../core/relief-mesh';
import type { Ctx } from './step-at-time';

type Picture = ImageBitmap | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas;
type Surface = (HTMLCanvasElement | OffscreenCanvas) & { getContext(id: string, attrs?: unknown): unknown };
type GL = WebGLRenderingContext | WebGL2RenderingContext;

const pictures = new Map<string, Picture | null>(), loading = new Map<string, Promise<void>>();

/** Who draws: Play (the flat land as a fallback, a warning) or the export (no fallback: stop). */
export type ReliefPolicy = 'play' | 'export';
let policy: ReliefPolicy = 'play';
/** Set by the export around its frames (and back to 'play' in its `finally`). */
export function setReliefPolicy(p: ReliefPolicy) { policy = p; }
export const reliefPolicy = () => policy;
const warned = new Set<string>();
/** The export's stop (kept apart from WebGL's own errors, so a catch round the drawing passes it on). */
export class ReliefMissingError extends Error {}
/** The decision when a relief asked for (`src`) is not drawn, for `reason`: under 'export' it throws (the export stops
 *  with this message); under 'play' it warns once per reason and the caller draws the flat land. Pure but for the
 *  warning. */
export function reliefNotDrawn(p: ReliefPolicy, src: string, reason: string): false {
  const message = `relief: the shaded relief ${src} was not drawn (${reason}); the frame would show flat land`;
  if (p === 'export') throw new ReliefMissingError(`${message}. The export stops: check the picture (pipeline --step world-relief) and WebGL.`);
  if (!warned.has(reason)) { warned.add(reason); console.warn(`${message} (Play: flat land as a fallback)`); }
  return false;
}
/** Reads the world's picture before the first frame (ui/clip-images.ts); a missing one stays missing (flat land). */
export function preloadRelief(src: string | undefined): Promise<void> {
  if (!src || pictures.has(src) || typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return Promise.resolve();
  let p = loading.get(src);
  if (!p) {
    p = fetch(dataUrl(src)).then((r) => (r.ok ? r.blob() : null)).then((blob) => (blob ? createImageBitmap(blob) : null)).then((pic) => { pictures.set(src, pic); }, () => { pictures.set(src, null); }).finally(() => { loading.delete(src); });
    loading.set(src, p);
  }
  return p;
}
export const reliefPicture = (src: string | undefined): Picture | null => (src ? pictures.get(src) ?? null : null);

const VERT = `
attribute vec3 aA; attribute vec3 aB; attribute vec2 aUv;
uniform vec3 uSa; uniform vec3 uSb; uniform vec2 uSize; uniform float uK;
varying vec2 vUv; varying float vFar;
void main() {
  float x = (uSa.x + aA.x * uSa.z) * (1.0 - uK) + (uSb.x + aB.x * uSb.z) * uK;
  float y = (uSa.y - aA.y * uSa.z) * (1.0 - uK) + (uSb.y - aB.y * uSb.z) * uK;
  vUv = aUv; vFar = max(aA.z, aB.z);
  gl_Position = vec4(x / uSize.x * 2.0 - 1.0, 1.0 - y / uSize.y * 2.0, 0.0, 1.0);
}`;
// uPass: 0 = only the triangles all on the far side, at uFar; 1 = only the others, in full; 2 = every triangle in full
const FRAG = `
precision highp float;
uniform sampler2D uTex; uniform float uFar; uniform float uPass;
varying vec2 vUv; varying float vFar;
void main() {
  float allFar = step(0.999, vFar);
  if (uPass < 0.5 && allFar < 0.5) discard;
  if (uPass > 0.5 && uPass < 1.5 && allFar > 0.5) discard;
  float a = uPass < 0.5 ? uFar : 1.0;
  gl_FragColor = vec4(texture2D(uTex, vUv).rgb * a, a);
}`;

interface Backend {
  canvas: Surface; gl: GL; lost: boolean;
  loc: { aA: number; aB: number; aUv: number; uSa: WebGLUniformLocation | null; uSb: WebGLUniformLocation | null; uSize: WebGLUniformLocation | null; uK: WebGLUniformLocation | null; uFar: WebGLUniformLocation | null; uPass: WebGLUniformLocation | null };
  count: number;
  /** The mesh in each projection on the GPU; a globe's by its view (`key`), filled again when the view changes. */
  placed: Map<Projection, { buffer: WebGLBuffer; key: string }>;
  textures: Map<string, WebGLTexture>;
}
let backend: Backend | null = null, unavailable = false;
/** A test's stand-in for the canvas (`null`: the browser's own). */
let surfaceOf: ((w: number, h: number) => Surface | null) | null = null;
export function setReliefBackendForTest(make: ((w: number, h: number) => Surface | null) | null, picture?: { src: string; picture: Picture | null }) {
  backend = null; unavailable = false; surfaceOf = make;
  if (picture) pictures.set(picture.src, picture.picture);
}

function makeSurface(w: number, h: number): Surface | null {
  if (surfaceOf) return surfaceOf(w, h);
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c as Surface; }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h) as Surface;
  return null;
}

function start(w: number, h: number): Backend | null {
  if (unavailable) return null;
  try {
    const canvas = makeSurface(w, h);
    const attrs = { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false, preserveDrawingBuffer: false };
    let gl = canvas ? (canvas.getContext('webgl2', attrs) as GL | null) : null;
    // (WebGL 1 draws a mesh this size only with 32-bit indices)
    if (canvas && !gl) { gl = canvas.getContext('webgl', attrs) as GL | null; if (gl && !gl.getExtension('OES_element_index_uint')) gl = null; }
    if (!canvas || !gl) { unavailable = true; return null; }
    const shader = (type: number, source: string) => { const s = gl!.createShader(type)!; gl!.shaderSource(s, source); gl!.compileShader(s); if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(String(gl!.getShaderInfoLog(s))); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(String(gl.getProgramInfoLog(prog)));
    gl.useProgram(prog);
    const mesh = reliefMesh();
    const uv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uv); gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW);
    const loc = { aA: gl.getAttribLocation(prog, 'aA'), aB: gl.getAttribLocation(prog, 'aB'), aUv: gl.getAttribLocation(prog, 'aUv'),
      uSa: gl.getUniformLocation(prog, 'uSa'), uSb: gl.getUniformLocation(prog, 'uSb'), uSize: gl.getUniformLocation(prog, 'uSize'), uK: gl.getUniformLocation(prog, 'uK'), uFar: gl.getUniformLocation(prog, 'uFar'), uPass: gl.getUniformLocation(prog, 'uPass') };
    gl.enableVertexAttribArray(loc.aUv); gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(loc.aA); gl.enableVertexAttribArray(loc.aB);
    const index = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
    gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const made: Backend = { canvas, gl, lost: false, loc, count: mesh.index.length, placed: new Map(), textures: new Map() };
    // a lost context: this backend is dropped, the next frame starts a new one (that frame's land is the flat fill)
    (canvas as unknown as EventTarget).addEventListener?.('webglcontextlost', () => { made.lost = true; if (backend === made) backend = null; });
    return made;
  } catch { unavailable = true; return null; }
}

function textureOf(be: Backend, src: string, picture: Picture): WebGLTexture | null {
  let tex = be.textures.get(src);
  if (tex) return tex;
  const gl = be.gl, size = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0, pw = (picture as { width: number }).width, ph = (picture as { height: number }).height;
  if (pw > size || ph > size) return null;
  tex = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture as TexImageSource);
  // mipmaps where the picture's size allows them (WebGL 2, or a power of two): the world is drawn smaller than it
  const pot = (n: number) => n > 0 && (n & (n - 1)) === 0, mips = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? true : pot(pw) && pot(ph);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  be.textures.set(src, tex);
  return tex;
}

function placedOf(be: Backend, p: Projection, centre: Centre): WebGLBuffer {
  const gl = be.gl, key = isGlobe(p) ? centre.join(',') : '';
  let own = be.placed.get(p);
  if (!own) { own = { buffer: gl.createBuffer()!, key: '?' }; be.placed.set(p, own); }
  if (own.key !== key) { gl.bindBuffer(gl.ARRAY_BUFFER, own.buffer); gl.bufferData(gl.ARRAY_BUFFER, reliefPositions(p, centre), isGlobe(p) ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); own.key = key; }
  return own.buffer;
}

/** The largest side of the relief's canvas, px (the export's frame is 2560 px wide). */
export const RELIEF_MAX_PX = 4096;

/** The world's picture `src` between map `a` and map `b` at `k` (0 = a, 1 = b), over the `w` x `h` frame of `g` (its
 *  own units; the canvas takes the context's scale), at `alpha`. `sa`, `sb`: each map's place on the frame; `centre`:
 *  the globe's view; `far`: how much of a globe's far side shows (the flat map's share). True when it was drawn. */
export function drawRelief(g: Ctx, w: number, h: number, src: string | undefined, a: Projection, b: Projection, centre: Centre, sa: ReliefScreen, sb: ReliefScreen, k: number, far: number, alpha: number): boolean {
  if (!src || !(alpha > 0.002) || !(w > 0) || !(h > 0)) return false;
  const picture = pictures.get(src);
  if (!picture) { if (picture === undefined) void preloadRelief(src); return reliefNotDrawn(policy, src, picture === undefined ? 'the picture was not read before the frame' : 'the picture is missing (its fetch or decoding failed)'); }
  // the context's own scale (a retina canvas, the explorer's box): the relief at the frame's pixels
  let scale = 1;
  try { const t = (g as CanvasRenderingContext2D).getTransform?.(); if (t && Number.isFinite(t.a)) scale = Math.hypot(t.a, t.b) || 1; } catch { /* a context without it: one px per unit */ }
  scale = Math.min(scale, RELIEF_MAX_PX / Math.max(w, h));
  const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
  const be = backend && !backend.lost ? backend : (backend = start(W, H));
  if (!be) return reliefNotDrawn(policy, src, 'no WebGL context for the relief');
  const gl = be.gl;
  try {
    if (be.canvas.width !== W || be.canvas.height !== H) { be.canvas.width = W; be.canvas.height = H; }
    const tex = textureOf(be, src, picture);
    if (!tex) return reliefNotDrawn(policy, src, 'the picture is larger than the GPU\'s largest texture');
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    const pa = placedOf(be, a, centre), pb = a === b ? pa : placedOf(be, b, centre);
    gl.bindBuffer(gl.ARRAY_BUFFER, pa); gl.vertexAttribPointer(be.loc.aA, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.vertexAttribPointer(be.loc.aB, 3, gl.FLOAT, false, 0, 0);
    gl.uniform3f(be.loc.uSa, sa.cx, sa.cy, sa.s); gl.uniform3f(be.loc.uSb, sb.cx, sb.cy, sb.s); gl.uniform2f(be.loc.uSize, w, h); gl.uniform1f(be.loc.uK, a === b ? 0 : k);
    const globe = isGlobe(a) || isGlobe(b), index = gl.UNSIGNED_INT;
    if (!globe) { gl.uniform1f(be.loc.uPass, 2); gl.drawElements(gl.TRIANGLES, be.count, index, 0); }
    else {
      if (far > 0.004) { gl.uniform1f(be.loc.uFar, Math.min(1, far)); gl.uniform1f(be.loc.uPass, 0); gl.drawElements(gl.TRIANGLES, be.count, index, 0); }
      gl.uniform1f(be.loc.uPass, 1); gl.drawElements(gl.TRIANGLES, be.count, index, 0);
    }
    if (be.lost || (gl as { isContextLost?: () => boolean }).isContextLost?.() === true) return reliefNotDrawn(policy, src, 'the WebGL context was lost');
  } catch (e) { if (e instanceof ReliefMissingError) throw e; return reliefNotDrawn(policy, src, `WebGL failed: ${e instanceof Error ? e.message : String(e)}`); }
  g.save();
  try { g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.drawImage(be.canvas as CanvasImageSource, 0, 0, w, h); } catch (e) { g.restore(); return reliefNotDrawn(policy, src, `the relief could not be laid on the frame: ${e instanceof Error ? e.message : String(e)}`); }
  g.restore();
  return true;
}
