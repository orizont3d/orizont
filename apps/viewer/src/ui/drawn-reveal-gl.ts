// Drawn reveal, the frames. The scene is baked once into three small pictures: the ink (red = when the pen reaches
// the mark, alpha = the line), the washes' colours, and the washes' time (blurred, so the front is soft); a WebGL2
// fragment shader composites them for any time t. Every frame is a function of t, so the live sheet and the export
// draw the same. Without WebGL2 (or with reduced motion) the final drawing is painted once in 2D (without the
// vignette, the grain and the pooling: a plainer last resort).
import { washFrom, drawnLength, type DrawnLook, type DrawnScene, WASH_UNION } from '../core/drawn-reveal';

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5); gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uInk;
uniform sampler2D uWashArt;
uniform sampler2D uWashTime;
uniform sampler2D uWashBlur;
uniform sampler2D uBlocks;
uniform sampler2D uTrees;
uniform float uTreeInk, uTreeCrowd;
uniform float uT;
uniform float uWashFrom; uniform float uInkTime, uSettle, uWashDur, uDry, uRag, uRim, uRimPx, uWet, uGrain, uPool, uVignette, uScale;
uniform vec2 uRes;
uniform vec2 uStart;
uniform vec3 uInkColor;
in vec2 vUv;
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { v += a * noise(p); p *= 2.07; a *= 0.5; } return v; }
void main() {
  vec2 px = vUv * uRes;
  vec2 q = px / uScale; // noise in frame pixels, the same at any device scale
  // The vignette: the drawing thins out into bare paper away from its start, along a ragged, blotchy edge; the
  // washes stop sooner than the ink, and break into specks before they stop (as on a painted sheet).
  float d = length((px - uStart) / uRes.y);
  float edge = d + (fbm(q / 90.0) - 0.5) * 0.35;
  float inkVig = 1.0 - smoothstep(uVignette * 0.85, uVignette * 1.1, edge);
  float washVig = 1.0 - smoothstep(uVignette * 0.6, uVignette * 0.95, edge + (noise(q / 3.0) - 0.5) * 0.12);
  // 1-2. The pen: a mark shows once the pen has reached it; fresh ink is lighter and settles to its final dark; a dry
  // pen skips a little on the paper's tooth.
  vec4 ink = texture(uInk, vUv);
  // A building's outline only where it faces the outside: walls shared with a neighbour, and the cuts where a
  // building is split (tile edges, parts), have buildings all round them, so they are not drawn.
  float inside = 1.0;
  for (int k = 0; k < 8; k++) { float a = float(k) * 0.785398; inside = min(inside, texture(uBlocks, vUv + vec2(cos(a), sin(a)) * 3.0 * uScale / uRes).a); }
  inside = step(0.5, inside);
  if (ink.g > 0.5) ink.a *= 1.0 - inside;
  // A tree's ink: lighter, and fading out where the trees crowd (a row along the river, a grove): there the washes
  // carry them, as a painter stops outlining every crown.
  if (ink.b > 0.5) ink.a *= uTreeInk * (1.0 - uTreeCrowd * smoothstep(0.25, 0.7, texture(uTrees, vUv).a));
  float tInk = ink.r * uInkTime;
  float tooth = 0.7 + 0.3 * smoothstep(0.25, 0.6, noise(q / 1.3));
  float inkOn = ink.a * tooth * inkVig * smoothstep(tInk - 0.03, tInk + 0.03, uT);
  float settled = smoothstep(tInk, tInk + uSettle, uT);
  vec3 inkC = mix(mix(uInkColor, vec3(0.55, 0.47, 0.38), 0.45), uInkColor, settled);
  // 3-4. The washes: a ragged front, a darker wet rim behind it, darker while wet, drying back; pigment uneven
  // (blotches and granulation) and pooled darker at each wash's edge.
  vec4 art = texture(uWashArt, vUv);
  float blurA = texture(uWashBlur, vUv).a;
  float rag = (noise(q / max(1.0, uRag * 3.0)) - 0.5) * 0.5 + (noise(q / max(1.0, uRag)) - 0.5) * 0.2;
  float tw = uWashFrom + texture(uWashTime, vUv).r * uWashDur + rag * uRag * 0.08;
  float front = uT - tw;
  float covered = smoothstep(-0.03, 0.03, front);
  float rim = covered * (1.0 - smoothstep(0.0, 0.05 * uRimPx, front));
  float wetness = 1.0 - smoothstep(0.0, uDry, front);
  float grain = noise(q / 1.6) * 0.5 + noise(q / 4.0) * 0.5;
  float blotch = fbm(q / 40.0);
  float pool = clamp((art.a - blurA) * 4.0, 0.0, 1.0) * (1.0 - inside); // no pooled seams inside a block
  vec3 wc = art.rgb * (1.0 - uRim * rim) * (1.0 - 0.18 * uWet * wetness);
  wc *= 1.0 - uGrain * (grain - 0.5) * 0.9;
  wc *= 1.0 - uPool * pool;
  float wa = art.a * covered * washVig * clamp(0.55 + 0.75 * blotch, 0.0, 1.0);
  vec4 w = vec4(wc * wa, wa);
  vec4 i = vec4(inkC * inkOn, inkOn);
  outColor = i + w * (1.0 - i.a);
}`;

type Ctx2 = OffscreenCanvasRenderingContext2D;
const trace = (g: Ctx2, pts: [number, number][], s: number) => { g.moveTo(pts[0][0] * s, pts[0][1] * s); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0] * s, pts[k][1] * s); };

/** The pixel scale for a w x h frame: the device's (at most 2), lowered on very large frames (3 tiers by pixels). */
export function drawnScale(w: number, h: number, dpr: number): number {
  const s = Math.min(2, dpr || 1), px = w * h;
  return px * s * s > 8e6 ? Math.max(0.75, Math.sqrt(8e6 / px)) : s; // ~8 million pixels at most, never under 0.75
}

export class DrawnReveal {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private textures: WebGLTexture[] = [];
  private finalArt: OffscreenCanvas | null = null;
  private look: DrawnLook;
  private scene: DrawnScene;
  private scale: number;
  private ink: OffscreenCanvas;
  private washArt: OffscreenCanvas;
  private washTime: OffscreenCanvas;
  private washBlur!: OffscreenCanvas;
  private blocks!: OffscreenCanvas;
  private trees!: OffscreenCanvas;

  constructor(scene: DrawnScene, look: DrawnLook, scale: number) {
    this.scene = scene; this.look = look; this.scale = scale;
    const W = Math.max(1, Math.round(scene.w * scale)), H = Math.max(1, Math.round(scene.h * scale));
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    // The ink, by hand: each line cut into short steps, nudged sideways by a smooth noise and its width varied like a
    // pen's pressure; red = when the pen arrives; the latest drawn first so the earliest stays on top where lines cross.
    // A third of the lines get a second, fainter pass (a sketch's doubled line).
    this.ink = new OffscreenCanvas(W, H);
    const gi = this.ink.getContext('2d')!;
    gi.lineCap = 'round'; gi.lineJoin = 'round';
    const wob = (k: number) => { const i = Math.floor(k), f = k - i, h = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) - 0.5; }; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f); };
    const segs: { a: [number, number]; b: [number, number]; t: number; w: number; alpha: number; building: boolean; tree: boolean }[] = [];
    const step = 7, amp = look.wobble;
    scene.lines.forEach((l, li) => {
      const passes = li % 3 === 0 ? 2 : 1;
      for (let pass = 0; pass < passes; pass++) {
        let run = li * 31.7 + pass * 13.3;
        for (let k = 1; k < l.pts.length; k++) {
          const [ax, ay] = l.pts[k - 1], [bx, by] = l.pts[k];
          const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / step));
          const nx = len ? -(by - ay) / len : 0, ny = len ? (bx - ax) / len : 0;
          let prev: [number, number] | null = null;
          for (let j = 0; j <= n; j++) {
            const f = j / n, r = run + (len * f) / 40;
            const off = wob(r) * amp * 2 + (pass ? 1.2 * amp : 0);
            const p: [number, number] = [ax + (bx - ax) * f + nx * off, ay + (by - ay) * f + ny * off];
            if (prev) segs.push({ a: prev, b: p, building: !!l.building, tree: !!l.tree, t: Math.min(l.t[k - 1], l.t[k]) + (pass ? 0.02 : 0), w: l.width * (0.65 + 0.7 * (wob(r * 1.7 + 5) + 0.5)), alpha: pass ? 0.45 : 1 });
            prev = p;
          }
          run += len / 40;
        }
      }
    });
    segs.sort((p, q2) => q2.t - p.t);
    for (const s of segs) {
      gi.globalAlpha = s.alpha;
      gi.strokeStyle = `rgb(${Math.round(Math.max(0, Math.min(1, s.t)) * 255)},${s.building ? 255 : 0},${s.tree ? 255 : 0})`; // green = a building's outline, blue = a tree's
      gi.lineWidth = s.w * scale;
      gi.beginPath(); gi.moveTo(s.a[0] * scale, s.a[1] * scale); gi.lineTo(s.b[0] * scale, s.b[1] * scale); gi.stroke();
    }
    gi.globalAlpha = 1;
    // The washes, loose: each a little off its outline and spilling over it (a brush, not a fill), its pigment
    // stronger or weaker; a blurred copy finds the edges where the pigment pools.
    this.washArt = new OffscreenCanvas(W, H);
    const ga = this.washArt.getContext('2d')!;
    ga.lineJoin = 'round';
    // The green washes come as polygons cut at the
    // tiles' edges, meeting edge to edge; painted each with its own alpha they double up along every seam. They are
    // painted as one surface at full alpha first, then laid on the sheet once, at the wash's alpha.
    const union = new OffscreenCanvas(W, H), gu = union.getContext('2d')!;
    gu.lineJoin = 'round'; gu.lineWidth = 3 * scale;
    let greens = 0;
    scene.washes.forEach((a, k) => {
      if (a.ring.length < 3) return;
      const dx = wob(k * 1.3) * 5 * scale * look.wobble, dy = wob(k * 2.1 + 7) * 5 * scale * look.wobble;
      if (WASH_UNION.has(a.color)) {
        greens++;
        gu.fillStyle = a.color; gu.strokeStyle = a.color;
        gu.save(); gu.translate(dx * 0.4, dy * 0.4);
        gu.beginPath(); trace(gu, a.ring, scale); gu.closePath(); gu.fill(); gu.stroke();
        gu.restore();
        return;
      }
      ga.globalAlpha = look.washOpacity * (0.7 + 0.6 * (wob(k * 0.7 + 3) + 0.5));
      ga.fillStyle = a.color; ga.strokeStyle = a.color; ga.lineWidth = 3 * scale;
      ga.save(); ga.translate(dx, dy);
      ga.beginPath(); trace(ga, a.ring, scale); ga.closePath(); ga.fill(); ga.stroke();
      ga.restore();
    });
    if (greens) { ga.globalAlpha = look.washOpacity * 0.95; ga.drawImage(union, 0, 0); }
    ga.globalAlpha = 1;
    // The blocks: every building filled, as one shape (the outlines inside it are hidden by the shader).
    this.blocks = new OffscreenCanvas(W, H);
    const gk = this.blocks.getContext('2d')!;
    gk.fillStyle = '#fff';
    for (const l of scene.lines) if (l.building && l.pts.length > 3) { gk.beginPath(); trace(gk, l.pts, scale); gk.closePath(); gk.fill(); }
    // How crowded the trees are: their crowns filled at a quarter size and blurred over a few crowns' width.
    const tq = 0.25, rawT = new OffscreenCanvas(Math.max(1, Math.round(W * tq)), Math.max(1, Math.round(H * tq)));
    const gq = rawT.getContext('2d')!;
    gq.fillStyle = 'rgba(255,255,255,0.55)';
    for (const l of scene.lines) if (l.tree && l.pts.length > 6) { gq.beginPath(); trace(gq, l.pts, scale * tq); gq.closePath(); gq.fill(); }
    this.trees = new OffscreenCanvas(rawT.width, rawT.height);
    const gtr = this.trees.getContext('2d')!;
    gtr.filter = `blur(${Math.max(2, 6 * scale * tq * 4)}px)`; gtr.drawImage(rawT, 0, 0); gtr.filter = 'none';
    this.washBlur = new OffscreenCanvas(W, H);
    const gb = this.washBlur.getContext('2d')!;
    gb.filter = `blur(${Math.max(1, 3 * scale)}px)`; gb.drawImage(this.washArt, 0, 0); gb.filter = 'none';
    const q = 0.25;
    const raw = new OffscreenCanvas(Math.max(1, Math.round(W * q)), Math.max(1, Math.round(H * q)));
    const gr = raw.getContext('2d')!;
    gr.fillStyle = '#fff'; gr.fillRect(0, 0, raw.width, raw.height);
    for (const a of [...scene.washes].sort((p, r) => r.t - p.t)) {
      if (a.ring.length < 3) continue;
      const v = Math.round(Math.max(0, Math.min(1, a.t)) * 255);
      gr.fillStyle = `rgb(${v},${v},${v})`; gr.beginPath(); trace(gr, a.ring, scale * q); gr.closePath(); gr.fill();
    }
    this.washTime = new OffscreenCanvas(raw.width, raw.height);
    const gt = this.washTime.getContext('2d')!;
    gt.filter = 'blur(4px)'; gt.drawImage(raw, 0, 0); gt.filter = 'none';
    this.initGl();
  }

  private initGl() {
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, alpha: true });
    if (!gl) return;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!v || !f) return;
    const p = gl.createProgram()!;
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return;
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['uInk', 'uWashArt', 'uWashTime', 'uT', 'uWashFrom', 'uInkTime', 'uSettle', 'uWashDur', 'uDry', 'uRag', 'uRim', 'uRimPx', 'uWet', 'uRes', 'uInkColor', 'uWashBlur', 'uGrain', 'uPool', 'uVignette', 'uScale', 'uStart', 'uBlocks', 'uTrees', 'uTreeInk', 'uTreeCrowd'].forEach((n) => { this.uniforms[n] = gl.getUniformLocation(p, n); });
    [this.ink, this.washArt, this.washTime, this.washBlur, this.blocks, this.trees].forEach((src, k) => {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.textures.push(t);
    });
    this.gl = gl; this.prog = p;
  }

  /** The drawing at `t` seconds since the effect started (the final drawing past its end, or without WebGL2). */
  /** `inkOnly` (14:36, the tear's wave): the lines at `t` with no wash at all. */
  render(t: number, inkOnly = false): CanvasImageSource {
    const gl = this.gl, L = this.look;
    // 14:09 (contexts lost, the 1955 drawing gone from the portal): a lost context paints the finished 2D frame.
    if (!gl || !this.prog || gl.isContextLost()) return this.final();
    t = Math.min(t, drawnLength(L)); // past the end: the last frame (the GL look, not the plain 2D one)
    const u = this.uniforms;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1i(u.uInk, 0); gl.uniform1i(u.uWashArt, 1); gl.uniform1i(u.uWashTime, 2); gl.uniform1i(u.uWashBlur, 3); gl.uniform1i(u.uBlocks, 4); gl.uniform1i(u.uTrees, 5); gl.uniform1f(u.uTreeInk, L.treeInk); gl.uniform1f(u.uTreeCrowd, L.treeCrowd);
    gl.uniform1f(u.uT, t - L.delay);
    gl.uniform1f(u.uInkTime, L.inkTime); gl.uniform1f(u.uSettle, L.settle); gl.uniform1f(u.uWashDur, L.washTime); gl.uniform1f(u.uDry, L.dry);
    gl.uniform1f(u.uWashFrom, inkOnly ? 1e9 : washFrom(L));
    gl.uniform1f(u.uRag, L.rag * this.scale); gl.uniform1f(u.uRim, L.rim); gl.uniform1f(u.uRimPx, L.rimPx); gl.uniform1f(u.uWet, L.wet);
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uGrain, L.grain); gl.uniform1f(u.uPool, L.pool); gl.uniform1f(u.uVignette, L.vignette > 0 ? L.vignette : 99); gl.uniform1f(u.uScale, this.scale);
    gl.uniform2f(u.uStart, this.canvas.width * L.cx, this.canvas.height * L.cy);
    const c = L.inkColor.replace('#', '');
    gl.uniform3f(u.uInkColor, parseInt(c.slice(0, 2), 16) / 255, parseInt(c.slice(2, 4), 16) / 255, parseInt(c.slice(4, 6), 16) / 255);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }

  /** The finished drawing, painted once in 2D: the washes, then the ink in its colour. */
  final(): CanvasImageSource {
    if (this.finalArt) return this.finalArt;
    const W = this.ink.width, H = this.ink.height;
    const lines = new OffscreenCanvas(W, H);
    const gl2 = lines.getContext('2d')!;
    gl2.drawImage(this.ink, 0, 0);
    gl2.globalCompositeOperation = 'source-in'; gl2.fillStyle = this.look.inkColor; gl2.fillRect(0, 0, W, H);
    const out = new OffscreenCanvas(W, H);
    const g = out.getContext('2d')!;
    g.drawImage(this.washArt, 0, 0);
    g.drawImage(lines, 0, 0);
    this.finalArt = out;
    return out;
  }

  dispose() {
    const gl = this.gl;
    if (gl) { this.textures.forEach((t) => gl.deleteTexture(t)); if (this.prog) gl.deleteProgram(this.prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    this.gl = null;
  }

  get size() { return { w: this.scene.w, h: this.scene.h }; }
  /** 14:29 (the console log): 'ok', 'lost' (the finished 2D frame stands in) or '2d' (no GL from the start). */
  get glState(): 'ok' | 'lost' | '2d' { return !this.gl ? '2d' : this.gl.isContextLost() ? 'lost' : 'ok'; }
  get counts() { return { lines: this.scene.lines.length, buildings: this.scene.buildings ?? 0 }; }
}
