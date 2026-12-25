// The sunrise front on the map (core/sunrise-front.ts): one ground quad round the front's centre, drawn in plain
// WebGL on the map's own context (one program, four vertices, no renderer of its own, no offscreen target), added
// over the ground and the buildings drawn before it and under the day's data layers. Its fragment shader is the twin
// of core/sunrise-front.ts frontAt. Nothing is drawn before the sweep begins.
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import type { FrontState } from '../core/sunrise-front';

const VERT = `attribute vec2 a_pos; uniform mat4 u_matrix; uniform float u_radius; varying vec2 v_m;
void main() { v_m = a_pos * u_radius; gl_Position = u_matrix * vec4(v_m, 0.0, 1.0); }`;

const FRAG = `precision highp float;
varying vec2 v_m;
uniform vec2 u_dir; uniform float u_pos; uniform float u_width; uniform float u_tail; uniform float u_all; uniform float u_radius;
uniform vec3 u_warm; uniform vec3 u_lift; uniform float u_time; uniform float u_dust; uniform float u_rays; uniform float u_px;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float d = u_pos - dot(v_m, u_dir);
  float edge = smoothstep(-0.5 * u_width, 0.5 * u_width, d);
  float lit = max(edge, u_all);
  float crest = edge * exp(-max(d, 0.0) / u_tail);
  vec3 c = u_lift * lit + u_warm * crest;
  if (u_rays > 0.0) {
    // decorative: a fan of soft rays from the Sun's side, 20 km behind the centre
    vec2 r = v_m + u_dir * 20000.0;
    float a = atan(r.x * u_dir.y - r.y * u_dir.x, dot(r, u_dir));
    c += u_warm * (u_rays * 0.6 * lit * pow(0.5 + 0.5 * cos(a * 90.0), 4.0));
  }
  if (u_dust > 0.0) {
    // decorative: motes in the crest's light, in the frame (a sparse hash, drifting on the effects' clock)
    vec2 g = (gl_FragCoord.xy / u_px + vec2(u_time * 3.0, u_time * 5.0)) / 9.0;
    float h = hash(floor(g));
    float mote = step(0.965, h) * smoothstep(0.32, 0.0, length(fract(g) - 0.5)) * (0.6 + 0.4 * sin(u_time * 1.7 + h * 50.0));
    c += u_warm * (u_dust * 4.0 * mote * crest);
  }
  // the quad's own edge never shows
  c *= 1.0 - smoothstep(0.7, 1.0, length(v_m) / u_radius);
  gl_FragColor = vec4(c, 0.0);
}`;

export interface FrontDraw { state: FrontState; centre: [number, number]; dust: boolean; rays: boolean; still: boolean }

type GL = WebGLRenderingContext | WebGL2RenderingContext;
const UNIFORMS = ['u_matrix', 'u_radius', 'u_dir', 'u_pos', 'u_width', 'u_tail', 'u_all', 'u_warm', 'u_lift', 'u_time', 'u_dust', 'u_rays', 'u_px'] as const;

export class SunriseFrontLayer implements CustomLayerInterface {
  readonly id = 'fx:sunrise-front';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;
  private map?: MLMap;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private at: Partial<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>> = {};
  private aPos = 0;
  private matrix = new Float32Array(16);
  /** What to draw at this frame (null: nothing), asked at every render. */
  private frame: () => FrontDraw | null;
  /** The last frame's edge (m) and whether anything was drawn: probes for the browser checks. */
  position = Number.NaN;
  drawn = false;

  constructor(frame: () => FrontDraw | null) { this.frame = frame; }

  setFrame(frame: () => FrontDraw | null) { this.frame = frame; this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: GL) {
    this.map = map;
    const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
    const p = gl.createProgram()!;
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('sunrise front: the shader did not link', gl.getProgramInfoLog(p)); gl.deleteProgram(p); return; }
    this.program = p;
    this.aPos = gl.getAttribLocation(p, 'a_pos');
    for (const u of UNIFORMS) this.at[u] = gl.getUniformLocation(p, u);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  }

  onRemove(_map: MLMap, gl: GL) {
    if (this.program) gl.deleteProgram(this.program);
    if (this.buffer) gl.deleteBuffer(this.buffer);
    this.program = null; this.buffer = null; this.map = undefined;
  }

  render(gl: GL, args: CustomRenderMethodInput) {
    this.drawn = false;
    if (!this.program || !this.buffer || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const f = this.frame();
    if (!f) return;
    const { state } = f;
    // the quad: the sweep's reach, the crest's tail and room for the far ground of a tilted view
    const radius = Math.max(20000, (Math.abs(state.position) + state.tail) * 3);
    // local metres (x east, y north) to clip: MapLibre's matrix times the centre's translation and a Mercator metre
    const o = MercatorCoordinate.fromLngLat(f.centre, 0), s = o.meterInMercatorCoordinateUnits();
    const m = args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>, out = this.matrix;
    for (let i = 0; i < 4; i++) {
      out[i] = m[i] * s; out[4 + i] = -m[4 + i] * s; out[8 + i] = m[8 + i] * s;
      out[12 + i] = m[i] * o.x + m[4 + i] * o.y + m[12 + i];
    }
    const vao = 'bindVertexArray' in gl ? gl : null;
    vao?.bindVertexArray(null);
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.enableVertexAttribArray(this.aPos);
    gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0);
    const u = this.at;
    gl.uniformMatrix4fv(u.u_matrix!, false, out);
    gl.uniform1f(u.u_radius!, radius);
    gl.uniform2f(u.u_dir!, state.dir[0], state.dir[1]);
    gl.uniform1f(u.u_pos!, state.position);
    gl.uniform1f(u.u_width!, state.width);
    gl.uniform1f(u.u_tail!, state.tail);
    gl.uniform1f(u.u_all!, state.all);
    gl.uniform3f(u.u_warm!, state.warm[0], state.warm[1], state.warm[2]);
    gl.uniform3f(u.u_lift!, state.lift[0], state.lift[1], state.lift[2]);
    gl.uniform1f(u.u_time!, f.still ? 0 : animSeconds() % 600);
    gl.uniform1f(u.u_dust!, f.dust ? 1 : 0);
    gl.uniform1f(u.u_rays!, f.rays ? 1 : 0);
    gl.uniform1f(u.u_px!, Math.max(1, gl.drawingBufferHeight / 1080));
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    // added over the frame; the frame's alpha stays
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(this.aPos);
    this.position = state.position; this.drawn = true;
    // the dust moves on its own clock; the sweep itself repaints when the clock or the clip's frame moves
    if (f.dust && !f.still && state.all < 1) this.map.triggerRepaint();
  }
}
