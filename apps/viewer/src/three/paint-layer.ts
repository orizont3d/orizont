// The painterly look: a custom layer placed under the labels copies what the map has drawn so far and draws it back
// through a Kuwahara filter (four quadrants around each pixel, the one with the least variance gives its mean: flat
// strokes with edges kept). Raw WebGL2 on MapLibre's context, which resets its own state after a custom layer. Left
// out by the automatic quality from level 2; an export always draws it.
import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { paintRadiusPx, type PaintLook } from '../core/paint-look';
import { dropped } from '../map/quality';

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform int uR;
uniform float uMix;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec3 m[4]; vec3 s[4];
  for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
  float n = float((uR + 1) * (uR + 1));
  for (int j = 0; j <= 10; j++) {
    if (j > uR) break;
    for (int i = 0; i <= 10; i++) {
      if (i > uR) break;
      vec3 c0 = texture(uTex, vUv + vec2(-i, -j) * uTexel).rgb;
      vec3 c1 = texture(uTex, vUv + vec2( i, -j) * uTexel).rgb;
      vec3 c2 = texture(uTex, vUv + vec2(-i,  j) * uTexel).rgb;
      vec3 c3 = texture(uTex, vUv + vec2( i,  j) * uTexel).rgb;
      m[0] += c0; s[0] += c0 * c0; m[1] += c1; s[1] += c1 * c1;
      m[2] += c2; s[2] += c2 * c2; m[3] += c3; s[3] += c3 * c3;
    }
  }
  float best = 1e9; vec3 col = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    vec3 mean = m[k] / n;
    vec3 v = abs(s[k] / n - mean * mean);
    float sigma = v.r + v.g + v.b;
    if (sigma < best) { best = sigma; col = mean; }
  }
  vec4 orig = texture(uTex, vUv);
  outColor = vec4(mix(orig.rgb, col, uMix), orig.a);
}`;

export class PaintLayer implements CustomLayerInterface {
  readonly id = 'three:paint';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private gl?: WebGL2RenderingContext;
  private prog?: WebGLProgram;
  private buf?: WebGLBuffer;
  private tex?: WebGLTexture;
  private look: PaintLook;

  constructor(look: PaintLook) { this.look = look; }

  setLook(look: PaintLook) { this.look = look; this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!('texStorage2D' in gl)) return; // WebGL1: no paint (the map stays as it is)
    this.gl = gl;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('paint layer:', gl.getProgramInfoLog(p)); return; }
    this.prog = p;
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.tex = gl.createTexture()!;
  }

  onRemove() {
    const gl = this.gl;
    if (!gl) return;
    if (this.prog) gl.deleteProgram(this.prog);
    if (this.buf) gl.deleteBuffer(this.buf);
    if (this.tex) gl.deleteTexture(this.tex);
    this.gl = undefined;
  }

  render() {
    const gl = this.gl;
    if (!gl || !this.prog || !this.tex || !this.buf || !this.look.enabled || dropped(this.map, 2)) return;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    // What the map has drawn so far, into the texture.
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, w, h, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Drawn back through the filter, over the whole frame.
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(this.prog);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uTex'), 0);
    gl.uniform2f(gl.getUniformLocation(this.prog, 'uTexel'), 1 / w, 1 / h);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uR'), paintRadiusPx(this.look, w / (this.map?.getCanvas().clientWidth || w)));
    gl.uniform1f(gl.getUniformLocation(this.prog, 'uMix'), this.look.mix);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
