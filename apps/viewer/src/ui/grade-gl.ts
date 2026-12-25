// The film grade of an export frame on the GPU (core/film-grade.ts), WebGL2 on an OffscreenCanvas: the frame in
// linear light, a quarter-size bright pass (exposed, peak-limited) blurred twice, then the grade over frame + bloom,
// back to sRGB. Drawn back into the frame's 2D context; null when the browser has no WebGL2 (the export says so).
import { FILM_GRADE_GLSL, type FilmGrade } from '../core/film-grade';

const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const LIN = `vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }`;
const BRIGHT = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform float uThreshold; in vec2 vUv; out vec4 o;
uniform float uExposure; uniform vec3 uWb;
${LIN}
void main() {
  vec3 c = lin(texture(uSrc, vUv).rgb) * uExposure * uWb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= smoothstep(uThreshold, uThreshold + 0.25, l);
  c *= 1.0 / max(max(c.r, max(c.g, c.b)), 1.0);   // the peak limiter: R, G, B scaled together
  o = vec4(c, 1.0);
}`;
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uStep; in vec2 vUv; out vec4 o;
void main() {
  vec3 c = texture(uSrc, vUv).rgb * 0.227;
  c += (texture(uSrc, vUv + uStep * 1.38).rgb + texture(uSrc, vUv - uStep * 1.38).rgb) * 0.316;
  c += (texture(uSrc, vUv + uStep * 3.23).rgb + texture(uSrc, vUv - uStep * 3.23).rgb) * 0.070;
  o = vec4(c, 1.0);
}`;
const FINAL = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform sampler2D uBloom; uniform float uBloomK; in vec2 vUv; out vec4 o;
${FILM_GRADE_GLSL}
${LIN}
void main() {
  vec3 c = lin(texture(uSrc, vUv).rgb);
  // The bloom is already exposed; grade() exposes again, so it is added unexposed.
  c += texture(uBloom, vUv).rgb * uBloomK / max(uExposure, 1e-3);
  c = grade(c);
  o = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

type GL = WebGL2RenderingContext;

export class GradePass {
  readonly canvas: OffscreenCanvas;
  private gl: GL;
  private progs: Record<'bright' | 'blur' | 'final', WebGLProgram>;
  private src: WebGLTexture;
  private rt: { tex: WebGLTexture; fb: WebGLFramebuffer }[];
  private w: number; private h: number; private qw: number; private qh: number;

  static create(w: number, h: number): GradePass | null {
    try { return new GradePass(w, h); } catch { return null; }
  }

  private constructor(w: number, h: number) {
    this.w = w; this.h = h; this.qw = Math.max(1, Math.round(w / 4)); this.qh = Math.max(1, Math.round(h / 4));
    this.canvas = new OffscreenCanvas(w, h);
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const compile = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); return s; };
    const link = (fs: string) => { const p = gl.createProgram()!; gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link'); return p; };
    this.progs = { bright: link(BRIGHT), blur: link(BLUR), final: link(FINAL) };
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = (tw: number, th: number) => {
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      return t;
    };
    this.src = tex(w, h);
    this.rt = [0, 1].map(() => { const t = tex(this.qw, this.qh); const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { tex: t, fb }; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Grades `frame` (w x h) and returns the canvas holding the result. */
  apply(frame: CanvasImageSource, p: FilmGrade): OffscreenCanvas {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, frame as TexImageSource);
    const program = (k: keyof GradePass['progs'], set: (u: (n: string) => WebGLUniformLocation | null) => void) => { const pr = this.progs[k]; gl.useProgram(pr); set((n) => gl.getUniformLocation(pr, n)); };
    const draw = (fb: WebGLFramebuffer | null, w: number, h: number) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    program('bright', (u) => { gl.uniform1i(u('uSrc'), 0); gl.uniform1f(u('uThreshold'), p.threshold); gl.uniform1f(u('uExposure'), p.exposure); gl.uniform3fv(u('uWb'), p.wb); });
    draw(this.rt[0].fb, this.qw, this.qh);
    for (const [from, to, sx, sy] of [[0, 1, 1, 0], [1, 0, 0, 1]] as const) {
      gl.bindTexture(gl.TEXTURE_2D, this.rt[from].tex);
      program('blur', (u) => { gl.uniform1i(u('uSrc'), 0); gl.uniform2f(u('uStep'), sx / this.qw, sy / this.qh); });
      draw(this.rt[to].fb, this.qw, this.qh);
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.rt[0].tex);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.src);
    program('final', (u) => {
      gl.uniform1i(u('uSrc'), 0); gl.uniform1i(u('uBloom'), 1); gl.uniform1f(u('uBloomK'), p.bloom);
      gl.uniform1f(u('uExposure'), p.exposure); gl.uniform3fv(u('uWb'), p.wb); gl.uniform1f(u('uContrast'), p.contrast);
      gl.uniform1f(u('uVibrance'), p.vibrance); gl.uniform3fv(u('uShadow'), p.shadow); gl.uniform3fv(u('uHighlight'), p.highlight);
    });
    draw(null, this.w, this.h);
    return this.canvas;
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
