// The pixel-block passage over the whole map frame. A custom layer on top: while the step's window runs, it copies
// what the map has drawn so far into a texture and draws it back through a fullscreen quad, each pixel read at `uv -
// 0.02 * offset` where the offset is the 34 x 34 grid's cell (NEAREST, so the cells move as blocks). Outside the
// window, and under reduced motion, it draws nothing. Raw WebGL2, no three.js; MapLibre restores its own state after
// a custom layer.
// Third-party code: see THIRD_PARTY.md.
import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { styleUsable } from './day-layers';
import { cleanGl, freeGl } from './gl-clean';
import { DP_GRID, DP_STRENGTH, PREV_FRAME, distortedLookNow, imageMixAt, offsetsAt, passageImageFile, spotOffsetsAt } from '../core/distorted-pixels';
import { dataUrl } from '@orizont3d/data/data';
import { windReadyU } from './windgl-layer';
import { stepSecondNow } from './node-click';

export const DISTORTED_ID = 'fx:distorted-pixels';
/** ?fxdebug=1: the passage's numbers (ui/FxDebug.tsx) */
export const dpDbg = { prev: false, prog: false, img: '', ready: false, share: -1, u: null as number | null, drawn: 0, error: '' };
/** the image a story's passage turns into, fetched ahead */
const imgCache = new Map<string, HTMLImageElement>();
/** Returns whether a fetch was started (false: already asked, or nothing to fetch, as "@prev", the frame kept in memory). */
export function prefetchPassageImage(file: string): boolean {
  if (!passageImageFile(file) || imgCache.has(file)) return false;
  const im = new Image(); im.crossOrigin = 'anonymous'; im.src = dataUrl(file); imgCache.set(file, im);
  im.onerror = () => { dpDbg.error = `image failed: ${file}`; };
  return true;
}

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D scene; uniform sampler2D grid; uniform float strength;
uniform sampler2D img; uniform float useImg; uniform vec2 imgScale;
in vec2 uv; out vec4 color;
void main() {
  vec4 g = texture(grid, vec2(uv.x, 1.0 - uv.y));   // row 0 of the grid is the top of the frame
  vec2 at = clamp(uv - strength * vec2(g.x, -g.y), vec2(0.0), vec2(1.0));
  // the image cover-fitted to the frame (centered), opaque; each block wholly the map or wholly the image (g.b)
  vec4 pic = texture(img, 0.5 + (at - 0.5) * imgScale);
  color = mix(texture(scene, at), vec4(pic.rgb, 1.0), useImg * g.b);
}`;

export class DistortedPixelsLayer implements CustomLayerInterface {
  id = DISTORTED_ID;
  type = 'custom' as const;
  renderingMode = '2d' as const;
  private map?: MLMap;
  private gl?: WebGL2RenderingContext;
  private prog: WebGLProgram | null = null;
  private quad: WebGLBuffer | null = null;
  private scene: WebGLTexture | null = null;
  private grid: WebGLTexture | null = null;
  private buf = new Float32Array(DP_GRID * DP_GRID * 2); private rgba = new Float32Array(DP_GRID * DP_GRID * 4); private mixBuf = new Float32Array(DP_GRID * DP_GRID * 4);
  private img: WebGLTexture | null = null; private imgFile = ''; private imgReady = false;
  private prev: WebGLTexture | null = null; private prevReady = false;

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!('texStorage2D' in gl)) return;   // WebGL2 only (the app's baseline); nothing is drawn otherwise
    this.gl = gl;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { dpDbg.error = `link: ${gl.getProgramInfoLog(p)}`; console.error('distorted pixels: the shader did not link', gl.getProgramInfoLog(p)); return; }
    this.prog = p;
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const tex = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    this.scene = tex();
    this.grid = tex();
  }

  render(gl0: WebGLRenderingContext | WebGL2RenderingContext) {
    const gl = this.gl, look = distortedLookNow();
    if (!gl || gl !== gl0 || !this.prog || !look) return;
    const u = stepSecondNow(), m = this.map;
    const where = (at: [number, number]): [number, number] | null => { if (!m) return null; const c = m.getCanvas(), p = m.project(at), x = p.x / c.clientWidth, y = p.y / c.clientHeight; return x < 0 || x > 1 || y < 0 || y > 1 ? null : [x, y]; };
    const off = offsetsAt(look, u, this.buf) ?? spotOffsetsAt(look, u, where, this.buf);
    // the frame kept for the next step's passage ("@prev"): copied as the map drew it, before anything of ours
    if (look.capture !== undefined && u !== null && u >= look.capture) {
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      if (!this.prev) { this.prev = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.prev); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.prev); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, W, H, 0);
      this.prevReady = true; dpDbg.prev = true;
    }
    const fromPrev = look.image?.file === PREV_FRAME;
    // the image the blocks turn the frame into (loaded once per file; until it is in, nothing of it is drawn)
    if (look.image && !fromPrev && look.image.file !== this.imgFile) {
      this.imgFile = look.image.file; this.imgReady = false;
      prefetchPassageImage(look.image.file);
      const im = imgCache.get(look.image.file)!;
      const upload = () => { const g = this.gl; if (!g || this.imgFile !== look.image?.file) return;
        this.img = this.img ?? g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.img);
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
        for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
        this.imgReady = true; this.map?.triggerRepaint(); };
      if (im.complete && im.naturalWidth > 0) upload(); else im.addEventListener('load', upload, { once: true });
    }
    // from the step before: held whole until this step's wind is drawn, then the blocks switch over the window counted
    // from that moment (every run the same; never a block of nothing)
    let mix: Float32Array | null = null;
    if (look.image && fromPrev && this.prevReady && u !== null) {
      const r = windReadyU();
      if (r === null) { for (let i = 0; i < DP_GRID * DP_GRID; i++) { this.mixBuf[4 * i] = 0; this.mixBuf[4 * i + 1] = 0; this.mixBuf[4 * i + 2] = 1; this.mixBuf[4 * i + 3] = 0; } mix = this.mixBuf; }
      else mix = imageMixAt(look, u - r, this.mixBuf);
    } else if (look.image && !fromPrev && this.imgReady) mix = imageMixAt(look, u, this.mixBuf);
    dpDbg.prog = !!this.prog; dpDbg.img = this.imgFile.split('/').pop() ?? ''; dpDbg.ready = this.imgReady; dpDbg.u = u; dpDbg.share = mix ? mix.reduce((acc, v, i) => (i % 4 === 2 ? acc + v : acc), 0) / (DP_GRID * DP_GRID) : -1;
    if (!off && !mix) return;
    // one RGBA cell each: the offsets (the passage's and the image's pushes added) and the image's share
    for (let i = 0; i < DP_GRID * DP_GRID; i++) {
      this.rgba[4 * i] = (off ? off[2 * i] : 0) + (mix ? mix[4 * i] : 0);
      this.rgba[4 * i + 1] = (off ? off[2 * i + 1] : 0) + (mix ? mix[4 * i + 1] : 0);
      this.rgba[4 * i + 2] = mix ? mix[4 * i + 2] : 0; this.rgba[4 * i + 3] = 0;
    }
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    cleanGl(gl);   // never the previous layer's stencil / scissor / depth / mask (map/gl-clean.ts)
    // what the map has drawn so far, then the grid of offsets
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.scene);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.grid);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, DP_GRID, DP_GRID, 0, gl.RGBA, gl.FLOAT, this.rgba);
    gl.useProgram(this.prog);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'scene'), 0);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'grid'), 1);
    gl.uniform1f(gl.getUniformLocation(this.prog, 'strength'), DP_STRENGTH);
    const pic = fromPrev ? this.prev : this.img;
    if (mix && pic) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, pic);
      const A = w / h, I = fromPrev ? A : look.image!.aspect;
      gl.uniform1i(gl.getUniformLocation(this.prog, 'img'), 2); gl.uniform1f(gl.getUniformLocation(this.prog, 'useImg'), 1);
      gl.uniform2f(gl.getUniformLocation(this.prog, 'imgScale'), A > I ? 1 : A / I, A > I ? I / A : 1);
    } else gl.uniform1f(gl.getUniformLocation(this.prog, 'useImg'), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const loc = gl.getAttribLocation(this.prog, 'p');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); dpDbg.drawn++;
    gl.disableVertexAttribArray(loc);
    gl.activeTexture(gl.TEXTURE0);
    this.map?.triggerRepaint();   // the window runs on the clip's clock: keep drawing while it lasts
  }

  onRemove() {
    const gl = this.gl; if (!gl) return;
    freeGl(gl, { textures: [this.scene, this.grid, this.img, this.prev], buffers: [this.quad], programs: [this.prog] });
    this.scene = this.grid = this.img = this.prev = null; this.quad = null; this.prog = null; this.imgFile = ''; this.imgReady = false; this.prevReady = false;
  }

}

/** Puts the passage's layer on the map, on top of everything drawn before it (called whenever the story's marks are set). */
export function ensureDistortedPixels(m: MLMap) {
  if (!styleUsable(m)) { window.setTimeout(() => ensureDistortedPixels(m), 100); return; }
  try {
    if (!m.getLayer(DISTORTED_ID)) m.addLayer(new DistortedPixelsLayer());
    else m.moveLayer(DISTORTED_ID);
  } catch (e) { console.error('distorted pixels: the layer was not added', e); }
}
