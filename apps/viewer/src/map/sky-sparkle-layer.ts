// The points come from the chart's own pipeline (pipeline/sources/sky_chart_25.py, sky-7nov-0600-sparkles.geojson),
// where the image draws them. Time is the step's second (map/node-click.ts stepSecondNow), so Play and the export
// are the same; reduced motion holds them still.
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { styleUsable } from './day-layers';
import { cleanGl, freeGl } from './gl-clean';
import { dataUrl } from '@orizont3d/data/data';
import { stepSecondNow } from './node-click';

export interface SkySparkleLook { file: string; size?: number; rate?: number }
let look: SkySparkleLook | null = null;
export const setSkySparkleLook = (l: SkySparkleLook | null) => { look = l; };
/** the pulses' clock for the dim discs (map/node-click.ts), the same as the shader's */
export const sparkleRate = () => look?.rate ?? 1;
export const SPARKLE_ID = 'fx:sky-sparkle';
const still = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const vert = `precision highp float;
attribute vec2 aPos; attribute float aScale; attribute vec3 aColor; attribute vec2 aWave;
uniform mat4 uMatrix; uniform float uTime; uniform float uSize; uniform float uPixelRatio;
varying vec3 vColor; varying float vLight;
void main() {
    gl_Position = uMatrix * vec4(aPos, 0.0, 1.0);
    // USize * aScale * uPixelRatio, times sin(time + phase); each star its rhythm (aWave: phase, speed)
    float w = 0.5 + 0.5 * sin(uTime * aWave.y / (0.6 + 0.25 * aScale) + aWave.x);
    gl_PointSize = uSize * aScale * uPixelRatio * (0.35 + 0.65 * w);
    vColor = aColor; vLight = 0.25 + 0.75 * w;
}`;
const frag = `precision mediump float;
varying vec3 vColor; varying float vLight;
void main() {
    // Strength = pow(1 - distance to the centre, 10)
    float strength = pow(1.0 - distance(gl_PointCoord, vec2(0.5)), 10.0);
    gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.35 * strength) * strength * vLight, 1.0);
}`;

interface Pts { origin: MercatorCoordinate; data: Float32Array; n: number }
const cache = new Map<string, Promise<Pts | null>>();
function load(file: string): Promise<Pts | null> {
  let p = cache.get(file);
  if (!p) {
    p = fetch(dataUrl(file)).then((r) => (r.ok ? r.json() : null)).then((fc: { features: { geometry: { coordinates: [number, number] }; properties: { r: number; color: string; ph: number; sp: number } }[] } | null) => {
      if (!fc?.features.length) return null;
      const c = fc.features[0].geometry.coordinates, origin = MercatorCoordinate.fromLngLat(c);
      const data = new Float32Array(fc.features.length * 8);
      fc.features.forEach((f, i) => {
        const m = MercatorCoordinate.fromLngLat(f.geometry.coordinates), hx = (k: number) => parseInt(f.properties.color.slice(1 + 2 * k, 3 + 2 * k), 16) / 255;
        data.set([m.x - origin.x, m.y - origin.y, f.properties.r, hx(0), hx(1), hx(2), f.properties.ph, f.properties.sp], i * 8);
      });
      return { origin, data, n: fc.features.length };
    }).catch(() => null);
    cache.set(file, p);
  }
  return p;
}

export const prefetchSparkles = (file: string) => { void load(file); };
class SkySparkleLayer implements CustomLayerInterface {
  id = SPARKLE_ID; type = 'custom' as const; renderingMode = '2d' as const;
  private gl?: WebGLRenderingContext; private map?: MLMap; private prog?: WebGLProgram; private buf?: WebGLBuffer;
  private loc: Record<string, number | WebGLUniformLocation | null> = {};
  private pts: Pts | null = null; private file = ''; private matrix = new Float32Array(16);
  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.gl = gl;
    const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'shader'); return x; };
    try {
      const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vert)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p);
      this.prog = p;
      for (const a of ['aPos', 'aScale', 'aColor', 'aWave']) this.loc[a] = gl.getAttribLocation(p, a);
      for (const u of ['uMatrix', 'uTime', 'uSize', 'uPixelRatio']) this.loc[u] = gl.getUniformLocation(p, u);
    } catch (e) { console.error('sky sparkle: the shader did not build', e); }
    this.buf = gl.createBuffer()!;
  }
  onRemove() { const gl = this.gl; if (gl) freeGl(gl, { buffers: [this.buf], programs: [this.prog] }); this.buf = undefined; this.prog = undefined; this.file = ''; this.pts = null; }
  render(gl0: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const gl = this.gl, l = look;
    if (!gl || gl0 !== gl || !l || !this.prog || !this.buf || args.defaultProjectionData.projectionTransition > 0.01) return;
    if (l.file !== this.file) { this.file = l.file; this.pts = null; void load(l.file).then((p) => { if (p && this.file === l.file) { this.pts = p; gl.bindBuffer(gl.ARRAY_BUFFER, this.buf!); gl.bufferData(gl.ARRAY_BUFFER, p.data, gl.STATIC_DRAW); this.map?.triggerRepaint(); } }); }
    const p = this.pts; if (!p) return;
    cleanGl(gl);   // never the previous layer's stencil / scissor / depth / mask (map/gl-clean.ts)
    // the map's matrix times the stars' origin (positions kept small, relative to it: no float jitter at zoom 12)
    const m = args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>, out = this.matrix;
    for (let i = 0; i < 4; i++) { out[i] = m[i]; out[4 + i] = m[4 + i]; out[8 + i] = m[8 + i]; out[12 + i] = m[i] * p.origin.x + m[4 + i] * p.origin.y + m[12 + i]; }
    const u = stepSecondNow();
    if ('bindVertexArray' in gl) (gl as WebGL2RenderingContext).bindVertexArray(null);
    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const attr = (name: string, k: number, off: number) => { const a = this.loc[name] as number; if (a < 0) return; gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, k, gl.FLOAT, false, 32, off * 4); };
    attr('aPos', 2, 0); attr('aScale', 1, 2); attr('aColor', 3, 3); attr('aWave', 2, 6);
    gl.uniformMatrix4fv(this.loc.uMatrix as WebGLUniformLocation, false, out);
    gl.uniform1f(this.loc.uTime as WebGLUniformLocation, still() ? 0 : (u ?? 0) * (l.rate ?? 1));
    gl.uniform1f(this.loc.uSize as WebGLUniformLocation, l.size ?? 9);
    gl.uniform1f(this.loc.uPixelRatio as WebGLUniformLocation, window.devicePixelRatio || 1);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, p.n);
    gl.disable(gl.BLEND);
    if (u !== null && !still()) this.map?.triggerRepaint();
  }
}

/** The twinkle over the sky chart, under the pixel-block passage; hidden on the steps without a look. */
export function ensureSkySparkle(m: MLMap) {
  if (!styleUsable(m)) { window.setTimeout(() => ensureSkySparkle(m), 100); return; }
  try {
    if (!look) { if (m.getLayer(SPARKLE_ID)) m.setLayoutProperty(SPARKLE_ID, 'visibility', 'none'); return; }
    const before = m.getLayer('fx:distorted-pixels') ? 'fx:distorted-pixels' : undefined;
    if (!m.getLayer(SPARKLE_ID)) m.addLayer(new SkySparkleLayer(), before);
    else { m.setLayoutProperty(SPARKLE_ID, 'visibility', 'visible'); m.moveLayer(SPARKLE_ID, before); }
  } catch (e) { console.error('sky sparkle: not added', e); }
}
