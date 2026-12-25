// Gaussian splats ON the map: a MapLibre custom layer in the map's own WebGL context, so a monument stands in
// the street with the terrain and buildings around it. Our own small renderer (no library: the ready ones weigh ~1 MB):
// each splat is a quad sized from its 3D covariance projected to the screen. The projection's Jacobian comes straight
// from the map's view-projection matrix (no separate camera needed); splats are sorted back to front on the CPU when
// the view turns. Only the captures in view from zoom 15 are loaded, the nearest first, a few at a time; the others are
// freed. The file is read with three.js's splat loaders (SPZ / SPLAT / PLY / KSPLAT).
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { exporting } from '../core/anim-clock';
import { backToFront, splatFormat, splatsToLoad, upright, type SplatEntry } from '../core/splats';

const MAX_ACTIVE = 3;
const FLOATS = 10; // centre 3, covariance 6, colour packed in 1

const VERT = `#version 300 es
precision highp float;
in vec2 aCorner;
in vec3 aCentre;
in vec3 aCovA; // xx xy xz
in vec3 aCovB; // yy yz zz
in vec4 aColor;
uniform mat4 uMVP;
uniform vec2 uViewport;
out vec4 vColor;
out vec2 vPos;
void main() {
  vec4 c = uMVP * vec4(aCentre, 1.0);
  if (c.w <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec2 ndc = c.xy / c.w;
  if (abs(ndc.x) > 1.3 || abs(ndc.y) > 1.3) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  // d(screen pixels) / d(local metres): rows of the view-projection, through the perspective divide.
  vec3 r0 = vec3(uMVP[0][0], uMVP[1][0], uMVP[2][0]);
  vec3 r1 = vec3(uMVP[0][1], uMVP[1][1], uMVP[2][1]);
  vec3 r3 = vec3(uMVP[0][3], uMVP[1][3], uMVP[2][3]);
  vec3 jx = (r0 * c.w - c.x * r3) / (c.w * c.w) * 0.5 * uViewport.x;
  vec3 jy = (r1 * c.w - c.y * r3) / (c.w * c.w) * 0.5 * uViewport.y;
  mat3 S = mat3(aCovA.x, aCovA.y, aCovA.z, aCovA.y, aCovB.x, aCovB.y, aCovA.z, aCovB.y, aCovB.z);
  float a = dot(jx, S * jx) + 0.3;
  float b = dot(jx, S * jy);
  float d = dot(jy, S * jy) + 0.3;
  float mid = 0.5 * (a + d);
  float rad = length(vec2(0.5 * (a - d), b));
  float l1 = mid + rad, l2 = max(mid - rad, 0.1);
  vec2 dir = abs(b) < 1e-9 ? (a >= d ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) : normalize(vec2(b, l1 - a));
  vec2 major = min(sqrt(2.0 * l1), 1024.0) * dir;
  vec2 minor = min(sqrt(2.0 * l2), 1024.0) * vec2(dir.y, -dir.x);
  vec2 off = (aCorner.x * major + aCorner.y * minor) * 2.0 / uViewport;
  vColor = aColor;
  vPos = aCorner;
  gl_Position = vec4((ndc + off) * c.w, c.z, c.w);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vPos;
out vec4 fragColor;
void main() {
  float A = -dot(vPos, vPos);
  if (A < -4.0) discard;
  float B = exp(A) * vColor.a;
  fragColor = vec4(B * vColor.rgb, B);
}`;

interface Loaded {
  entry: SplatEntry;
  count: number;
  /** Local metres (east, north, up) of every centre, for the sort. */
  centres: Float32Array;
  data: Float32Array;
  sorted: Float32Array;
  buffer: WebGLBuffer;
  vao: WebGLVertexArrayObject;
  model: Float64Array;
  lastSort: number;
  lastKey: string;
}

async function parse(url: string) {
  const f = splatFormat(url);
  const loader = f === 'spz' ? new (await import('three/examples/jsm/loaders/SPZLoader.js')).SPZLoader()
    : f === 'splat' ? new (await import('three/examples/jsm/loaders/SPLATLoader.js')).SPLATLoader()
      : f === 'ply' ? new (await import('three/examples/jsm/loaders/GaussianSplatPLYLoader.js')).GaussianSplatPLYLoader()
        : f === 'ksplat' ? new (await import('three/examples/jsm/loaders/KSPLATLoader.js')).KSPLATLoader() : null;
  if (!loader) throw new Error('format');
  return loader.loadAsync(url);
}

/** Local metres -> Mercator: the anchor, metres to Mercator units, y flipped (Mercator y grows southward). */
function modelMatrix(e: SplatEntry): Float64Array {
  const o = MercatorCoordinate.fromLngLat([e.lon, e.lat], 0);
  const s = o.meterInMercatorCoordinateUnits();
  const m = new Float64Array(16);
  m[0] = s; m[5] = -s; m[10] = s; m[12] = o.x; m[13] = o.y; m[14] = 0; m[15] = 1;
  return m;
}

function mul(a: ArrayLike<number>, b: ArrayLike<number>): Float32Array {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let v = 0;
    for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = v;
  }
  return o;
}

export class SplatLayer implements CustomLayerInterface {
  readonly id = 'three:splats';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private gl?: WebGL2RenderingContext;
  private program?: WebGLProgram;
  private corners?: WebGLBuffer;
  private loaded = new Map<string, Loaded>();
  private loading = new Set<string>();
  private entries: SplatEntry[] = [];
  private resolve: (url: string) => string;
  /** Called when a capture starts, finishes or fails loading (for the pins). */
  onState?: (id: string, state: 'loading' | 'ready' | 'error') => void;

  constructor(resolve: (url: string) => string) { this.resolve = resolve; }

  setEntries(entries: SplatEntry[]) {
    this.entries = entries;
    this.update();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.gl = gl as WebGL2RenderingContext;
    const g = this.gl;
    const sh = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); return s; };
    const p = g.createProgram()!;
    g.attachShader(p, sh(g.VERTEX_SHADER, VERT));
    g.attachShader(p, sh(g.FRAGMENT_SHADER, FRAG));
    g.linkProgram(p);
    // A shader this GPU refuses leaves the layer off, and says why in the console.
    if (!g.getProgramParameter(p, g.LINK_STATUS)) { console.warn('splat shader:', g.getProgramInfoLog(p)); return; }
    this.program = p;
    this.corners = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, this.corners);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-2, -2, 2, -2, 2, 2, -2, 2]), g.STATIC_DRAW);
    map.on('moveend', this.update);
    this.update();
  }

  onRemove() {
    this.map?.off('moveend', this.update);
    for (const id of [...this.loaded.keys()]) this.free(id);
    if (this.gl && this.program) this.gl.deleteProgram(this.program);
    if (this.gl && this.corners) this.gl.deleteBuffer(this.corners);
  }

  /** Load what is in view, free what left it. */
  private update = () => {
    const m = this.map;
    if (!m) return;
    const b = m.getBounds();
    const c = m.getCenter();
    const want = new Set(splatsToLoad(this.entries, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], [c.lng, c.lat], m.getZoom(), MAX_ACTIVE));
    for (const id of [...this.loaded.keys()]) if (!want.has(id)) this.free(id);
    for (const id of want) if (!this.loaded.has(id) && !this.loading.has(id)) void this.load(id);
  };

  private async load(id: string) {
    const e = this.entries.find((x) => x.id === id);
    const g = this.gl;
    if (!e || !g) return;
    this.loading.add(id);
    this.onState?.(id, 'loading');
    try {
      const geo = await parse(this.resolve(e.url));
      const pos = geo.getAttribute('position').array as ArrayLike<number>;
      const cov = geo.getAttribute('covariance').array as ArrayLike<number>;
      const col = geo.getAttribute('color').array as ArrayLike<number>;
      const n = pos.length / 3;
      const up = e.pose?.up ?? '-y';
      const k = e.pose?.scale ?? 1;
      const h = ((e.pose?.heading ?? 0) * Math.PI) / 180;
      const [ox, oy, oz] = e.pose?.offset ?? [0, 0, 0];
      const ch = Math.cos(h), sh = Math.sin(h);
      // The rotation R (capture -> east, north, up, then the heading) applied to the covariance: R S R^T.
      const R = [0, 1, 2].map((i) => { const v: [number, number, number] = [0, 0, 0]; v[i] = 1; const u = upright(up, v); return [u[0] * ch + u[1] * sh, -u[0] * sh + u[1] * ch, u[2]]; });
      const data = new Float32Array(n * FLOATS);
      const centres = new Float32Array(n * 3);
      const u8 = new Uint8Array(data.buffer);
      const isU8 = col instanceof Uint8Array || col instanceof Uint8ClampedArray;
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        const px = (R[0][0] * x + R[1][0] * y + R[2][0] * z) * k + ox;
        const py = (R[0][1] * x + R[1][1] * y + R[2][1] * z) * k + oy;
        const pz = (R[0][2] * x + R[1][2] * y + R[2][2] * z) * k + oz;
        centres[i * 3] = px; centres[i * 3 + 1] = py; centres[i * 3 + 2] = pz;
        const S = [[cov[i * 6], cov[i * 6 + 1], cov[i * 6 + 2]], [cov[i * 6 + 1], cov[i * 6 + 3], cov[i * 6 + 4]], [cov[i * 6 + 2], cov[i * 6 + 4], cov[i * 6 + 5]]];
        // M = R^T as rows: Mrow_r = (R[0][r], R[1][r], R[2][r]); Sigma' = M S M^T, times k^2.
        const M = [0, 1, 2].map((r) => [R[0][r], R[1][r], R[2][r]]);
        const MS = M.map((row) => [0, 1, 2].map((cc) => row[0] * S[0][cc] + row[1] * S[1][cc] + row[2] * S[2][cc]));
        const P = (r: number, cc: number) => (MS[r][0] * M[cc][0] + MS[r][1] * M[cc][1] + MS[r][2] * M[cc][2]) * k * k;
        const o = i * FLOATS;
        data[o] = px; data[o + 1] = py; data[o + 2] = pz;
        data[o + 3] = P(0, 0); data[o + 4] = P(0, 1); data[o + 5] = P(0, 2);
        data[o + 6] = P(1, 1); data[o + 7] = P(1, 2); data[o + 8] = P(2, 2);
        const b = (o + 9) * 4;
        for (let j = 0; j < 4; j++) u8[b + j] = isU8 ? col[i * 4 + j] : Math.round(Math.min(1, Math.max(0, col[i * 4 + j])) * 255);
      }
      geo.dispose();
      if (!this.loading.has(id)) return; // freed while loading
      const buffer = g.createBuffer()!;
      g.bindBuffer(g.ARRAY_BUFFER, buffer);
      g.bufferData(g.ARRAY_BUFFER, data.byteLength, g.DYNAMIC_DRAW);
      const vao = g.createVertexArray()!;
      g.bindVertexArray(vao);
      const loc = (name: string) => g.getAttribLocation(this.program!, name);
      g.bindBuffer(g.ARRAY_BUFFER, this.corners!);
      g.enableVertexAttribArray(loc('aCorner'));
      g.vertexAttribPointer(loc('aCorner'), 2, g.FLOAT, false, 0, 0);
      g.bindBuffer(g.ARRAY_BUFFER, buffer);
      const stride = FLOATS * 4;
      const attr = (name: string, size: number, type: number, norm: boolean, offset: number) => {
        const l = loc(name);
        g.enableVertexAttribArray(l);
        g.vertexAttribPointer(l, size, type, norm, stride, offset);
        g.vertexAttribDivisor(l, 1);
      };
      attr('aCentre', 3, g.FLOAT, false, 0);
      attr('aCovA', 3, g.FLOAT, false, 12);
      attr('aCovB', 3, g.FLOAT, false, 24);
      attr('aColor', 4, g.UNSIGNED_BYTE, true, 36);
      g.bindVertexArray(null);
      this.loaded.set(id, { entry: e, count: n, centres, data, sorted: new Float32Array(data.length), buffer, vao, model: modelMatrix(e), lastSort: 0, lastKey: '' });
      this.onState?.(id, 'ready');
      this.map?.triggerRepaint();
    } catch (err) {
      console.warn('splat load:', e.url, err);
      this.onState?.(id, 'error');
    } finally {
      this.loading.delete(id);
    }
  }

  private free(id: string) {
    this.loading.delete(id);
    const l = this.loaded.get(id);
    if (l && this.gl) { this.gl.deleteBuffer(l.buffer); this.gl.deleteVertexArray(l.vao); }
    this.loaded.delete(id);
  }

  /** Re-sort a capture back to front for the current view: at most 4 times a second, and only when the view turned. */
  private sort(l: Loaded, mvp: Float32Array, now: number) {
    const key = [mvp[3], mvp[7], mvp[11], mvp[15]].map((v) => v.toPrecision(3)).join();
    // During an export every frame is sorted for its own view (no throttle on the wall clock).
    if (key === l.lastKey || (!exporting() && now - l.lastSort < 250)) return;
    l.lastKey = key; l.lastSort = now;
    const depths = new Float32Array(l.count);
    for (let i = 0; i < l.count; i++) depths[i] = mvp[3] * l.centres[i * 3] + mvp[7] * l.centres[i * 3 + 1] + mvp[11] * l.centres[i * 3 + 2] + mvp[15];
    const order = backToFront(depths);
    for (let i = 0; i < l.count; i++) l.sorted.set(l.data.subarray(order[i] * FLOATS, order[i] * FLOATS + FLOATS), i * FLOATS);
    const g = this.gl!;
    g.bindBuffer(g.ARRAY_BUFFER, l.buffer);
    g.bufferSubData(g.ARRAY_BUFFER, 0, l.sorted);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const g = this.gl;
    if (!g || !this.program || !this.loaded.size) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return; // Mercator only
    const vp = args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>;
    const now = performance.now();
    g.useProgram(this.program);
    g.uniform2f(g.getUniformLocation(this.program, 'uViewport'), g.drawingBufferWidth, g.drawingBufferHeight);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    g.depthMask(false);
    for (const l of this.loaded.values()) {
      const mvp = mul(vp, l.model);
      this.sort(l, mvp, now);
      g.uniformMatrix4fv(g.getUniformLocation(this.program, 'uMVP'), false, mvp);
      g.bindVertexArray(l.vao);
      g.drawArraysInstanced(g.TRIANGLE_FAN, 0, 4, l.count);
    }
    g.bindVertexArray(null);
    g.depthMask(true);
  }
}
