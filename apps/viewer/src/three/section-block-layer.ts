// NOT SEEN ON A SCREEN YET (written without a browser): the heights come from the map's terrain once it has settled
// ('idle'). The tube is one continuous sweep (core/canal-tube.ts: rounded corners, frames carried along the tangent)
// and may run the canal's whole mapped route (look.whole), the open stretches thinner and lighter than the covered
// ones; it turns into a flat schematic in place while the block's solids go, then dissolves (core/section-block.ts
// dissolveAt). The tube lies at the surface height: its depth is not known, and none is drawn.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { SECTION_BLOCK, alongMetres, clipPlaneOf, crossing, cutPlane, dissolveAt, faceMesh, fillHeights, fromMetres, gridLngLat, groundMesh, onBlock, pulseTiming, smoothAlong, tubePath, tubeZ, type Dissolve, type LngLat, type SectionBlockLook } from '../core/section-block';
import { insideRanges, resample, roundCorners, sweepMesh, tubeFrames, type Pt } from '../core/canal-tube';
import type { CanalRoute } from '../core/canal';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer, withSettings } from './renderers';

const RADIAL = 10;
/** How many times the layer asks the terrain again (on 'idle') for heights it did not have. */
const TRIES = 6;

const TUBE_VERT = /* glsl */ `
#include <common>
#include <clipping_planes_pars_vertex>
attribute float aU; attribute float aHidden; attribute float aShade; attribute vec3 aTarget;
uniform float uMorph;
varying float vU; varying float vHidden; varying float vShade;
void main() { vU = aU; vHidden = aHidden; vShade = aShade;
  // the schematic in place: every ring moves to its own place on the flat ribbon (the same rings, so nothing tears)
  vec4 mvPosition = modelViewMatrix * vec4(mix(position, aTarget, uMorph), 1.0); gl_Position = projectionMatrix * mvPosition;
#include <clipping_planes_vertex>
}`;
const TUBE_FRAG = /* glsl */ `
#include <common>
#include <clipping_planes_pars_fragment>
uniform float uTime; uniform float uCount; uniform float uSeconds; uniform float uWidth; uniform vec3 uColor; uniform float uOpacity;
uniform float uMorph; uniform float uLighten; uniform float uLen; uniform float uDash;
varying float vU; varying float vHidden; varying float vShade;
void main() {
#include <clipping_planes_fragment>
  float phase = vU * uCount - (uTime / uSeconds) * uCount;
  float f = fract(phase); float d = min(f, 1.0 - f) / uCount;
  float k = exp(-(d * d) / (2.0 * uWidth * uWidth));
  vec3 c = mix(uColor * 0.25, uColor, k);
  // the open stretches lighter than the covered ones
  c = mix(c, vec3(1.0), uLighten * (1.0 - vHidden) * (1.0 - 0.6 * k));
  // a round tube reads by its top being lighter than its sides; the schematic is flat
  c *= mix(0.72 + 0.28 * vShade, 1.0, uMorph);
  // the schematic: the covered stretches dashed, the convention of the map's own line
  float gap = step(0.5, fract(vU * uLen / uDash)) * step(0.5, vHidden);
  gl_FragColor = vec4(c, uOpacity * (1.0 - 0.85 * uMorph * gap));
}`;

export class SectionBlockLayer implements CustomLayerInterface {
  readonly id = 'three:section-block';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private look: SectionBlockLook;
  private signature = '';
  private group = new THREE.Group();
  private materials: THREE.Material[] = [];
  private solids: THREE.MeshBasicMaterial[] = [];
  private tubeUniforms = {
    uTime: { value: 0 }, uCount: { value: 5 }, uSeconds: { value: 14 }, uWidth: { value: 0.03 }, uColor: { value: new THREE.Color() }, uOpacity: { value: 1 },
    uMorph: { value: 0 }, uLighten: { value: 0 }, uLen: { value: 1 }, uDash: { value: 1 },
  };
  private plane = new THREE.Plane();
  private state: Dissolve = { morph: 0, solids: 1, opacity: 1, profile: 0 };
  private started = 0;
  private still = prefersReducedMotion();
  private ready = false;
  private tries = 0;
  private route: CanalRoute | null;

  constructor(look: SectionBlockLook, route: CanalRoute | null = null) { this.look = look; this.signature = JSON.stringify(look); this.route = route; this.scene.add(this.group); }

  /** A new look restarts the step's clock (the schematic and the dissolve are timed from the step's start); the same look again changes nothing. */
  setLook(look: SectionBlockLook) {
    const signature = JSON.stringify(look);
    if (signature === this.signature) return;
    this.look = look; this.signature = signature; this.started = animSeconds(); this.tries = 0; this.build();
  }

  /** The canal's route (data/<place>/canal.geojson), once it is in. */
  setCanal(route: CanalRoute | null) { if (route === this.route) return; this.route = route; this.tries = 0; this.build(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    this.started = animSeconds();
    this.build();
    map.on('idle', this.rebuildOnce);
  }

  // The terrain answers only where its tiles are in: ask again when the map has settled, a few times at most (a route
  // partly outside the loaded terrain must not keep the map from ever resting).
  private rebuildOnce = () => { if (!this.ready && this.tries < TRIES) { this.tries++; this.build(); } };

  onRemove() { this.map?.off('idle', this.rebuildOnce); this.clear(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined; }

  private clear() { this.group.children.slice().forEach((o) => { this.group.remove(o); (o as THREE.Mesh).geometry?.dispose(); }); this.materials.forEach((m) => m.dispose()); this.materials = []; this.solids = []; }

  private build() {
    const m = this.map;
    if (!m) return;
    this.clear();
    const look = this.look, o = look.line[0];
    const centre = fromMetres(o, [0, 0]);
    const toLocal = localFrame(centre, this.origin);
    const local = (p: LngLat) => toLocal(p[0], p[1]);
    const pl = cutPlane(look);
    if (!pl) return;
    // a map without terrain is flat: its surface is at 0 everywhere, and that is the height asked for (not a missing one)
    const flat = !m.getTerrain();
    const ask = (p: LngLat) => { if (flat) return 0; const h = m.queryTerrainElevation(p); return typeof h === 'number' && Number.isFinite(h) ? h : null; };
    let ready = true;
    if (look.block) {
      const heights = gridLngLat(look).map(ask);
      ready = heights.some((h) => h !== null);
      const add = (mesh: { positions: number[]; indices: number[] }, color: string) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mesh.positions), 3));
        g.setIndex(mesh.indices); g.computeVertexNormals();
        const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true });
        this.materials.push(mat); this.solids.push(mat);
        const mesh3 = new THREE.Mesh(g, mat); mesh3.frustumCulled = false; this.group.add(mesh3);
      };
      add(groundMesh(look, heights, local), look.ground);
      add(faceMesh(look, heights, local), look.face);
    }
    // The canal: one tube along its path at the surface height (its depth is not known), the whole route or the covered
    // stretch cut at the plane.
    const path = tubePath(look, this.route);
    if (path && (look.whole || crossing(look, path.points))) {
      const asked = path.points.map(ask), along0 = alongMetres(path.points), known = fillHeights(asked);
      if (asked.some((h) => h === null)) ready = false;
      if (known) {
        const R = look.tubeRadius * look.exag, hs = smoothAlong(known, along0, 60);
        // [x, y, z, metres along the mapped path]: the last rides through the rounding and the resampling
        const pts: Pt[] = path.points.map((p, i) => { const [x, y] = local(p); return [x, y, tubeZ(hs[i], look.block ? onBlock(look, p, 60) : 0, look), along0[i]]; });
        const total = along0[along0.length - 1];
        const { points, along } = resample(roundCorners(pts, 3.5 * R), Math.max(4, total / 2400));
        const hidden = points.map((p) => insideRanges(p[3], path.hidden, 12));
        const mesh = sweepMesh(points, along, tubeFrames(points), (i) => R * (look.open.radius + (1 - look.open.radius) * hidden[i]), RADIAL, 0.5);
        const g = new THREE.BufferGeometry(), n = mesh.u.length, aHidden = new Float32Array(n), aShade = new Float32Array(n);
        for (let i = 0; i < n; i++) { aHidden[i] = hidden[Math.floor(i / mesh.ringSize)]; aShade[i] = mesh.normals[i * 3 + 2] * 0.5 + 0.5; }
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mesh.positions), 3));
        g.setAttribute('aTarget', new THREE.BufferAttribute(new Float32Array(mesh.target), 3));
        g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(mesh.u), 1));
        g.setAttribute('aHidden', new THREE.BufferAttribute(aHidden, 1));
        g.setAttribute('aShade', new THREE.BufferAttribute(aShade, 1));
        g.setIndex(mesh.indices);
        const c = clipPlaneOf(pl), [px, py] = local(o);
        // The layer's local metres are x east, y north (the flip to Mercator's y is in the origin matrix), the
        // frame of clipPlaneOf: the normal as it is (it was mirrored in y, harmless only for a north-south line)
        this.plane.normal.set(c.normal[0], c.normal[1], 0);
        this.plane.constant = -(this.plane.normal.x * px + this.plane.normal.y * py);
        const length = along[along.length - 1], timing = pulseTiming(length, look), un = this.tubeUniforms;
        un.uCount.value = timing.count; un.uSeconds.value = timing.seconds; un.uWidth.value = timing.width;
        un.uLighten.value = look.open.lighten; un.uLen.value = length; un.uDash.value = Math.max(1, 1.5 * R);
        // this shader writes its colour as it is (sRGB straight): set without the linear conversion Color.set does
        un.uColor.value.setStyle(look.pulses.color, THREE.LinearSRGBColorSpace);
        const mat = new THREE.ShaderMaterial({ vertexShader: TUBE_VERT, fragmentShader: TUBE_FRAG, uniforms: un, clipping: !look.whole, clippingPlanes: look.whole ? [] : [this.plane], transparent: true, side: THREE.DoubleSide });
        this.materials.push(mat);
        const tube = new THREE.Mesh(g, mat); tube.frustumCulled = false; this.group.add(tube);
      }
    } else if (look.whole || !look.tube.length) ready = ready && !!this.route;
    this.ready = ready;
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.group.children.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // reduced motion: no animation, the end states as stills (the pulses at t = 0, the schematic at once where the step has one)
    const t = this.still ? 0 : animSeconds() - this.started;
    const d = dissolveAt(t, this.still, this.look, this.state);
    this.tubeUniforms.uTime.value = t;
    this.tubeUniforms.uOpacity.value = d.opacity;
    this.tubeUniforms.uMorph.value = d.morph;
    for (const mat of this.solids) mat.opacity = d.solids;
    this.group.visible = d.opacity > 0.01 || d.solids > 0.01;
    // the clipping planes of the block, on the map's shared renderer only for this draw
    const r = this.renderer;
    withSettings(r, { localClippingEnabled: true }, () => drawLayer(r, this.scene, this.camera, args, this.origin));
    if (!this.still) this.map?.triggerRepaint();
  }
}

export { SECTION_BLOCK };
