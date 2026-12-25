// Clouds on the map: flat soft sprites at cloud height around the view's centre, drifting on the shared clock
// (frame-exact in an export), with their shadows on the ground cast along the real sun; a custom layer in the
// map's own WebGL context, depth-tested so the hills stand through a low deck and the buildings cut the shadows.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { cloudsAround, rimColorFor, shadowOffset, type Clouds } from '../core/clouds';
import { cloudQuads, cloudTexture, type CloudQuads, type QuadsClip } from './cloud-sprites';
import { discOf } from '../core/disc-clip';
import { discCloudsAt, type DiscClouds } from '../core/disc-clouds';
import { cloudPuffs, type CloudPuffs } from './cloud-puffs';
import { cloudSlabs, type CloudSlabs } from './cloud-slabs';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { localFrame } from './layer-camera';
import { prefersReducedMotion } from '../core/motion';
import { dropped, tierQualityLevel } from '../map/quality';
import { densityAt, thin } from '../core/gpu-tier';
import { deckVeil } from '../core/cloud-veil';

const RADIUS_M = 14000;
/** MapLibre's default vertical field of view (radians). */
const FOV = 0.6435011087932844;

export class CloudLayer implements CustomLayerInterface {
  readonly id = 'three:clouds';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  // A real camera (position and orientation from the map): the puffs face it; its projection is set so that
  // projection x view = the map's matrix (the view cancels out, the orientation stays for the billboards).
  private camera = new THREE.PerspectiveCamera();
  private origin = new THREE.Matrix4();
  private centre: [number, number] = [0, 0];
  private quads?: CloudQuads;
  private puffs?: CloudPuffs;
  private slabs?: CloudSlabs;
  private look: Clouds;
  private color: string;
  private sun = { azimuth: 180, altitude: -10 };
  private ground = 0;
  private sunLight?: THREE.DirectionalLight;
  private reducedMotion = prefersReducedMotion();
  // #248: the veil when the camera is inside the deck, a full-screen quad drawn after the clouds, in their colour.
  private veilScene = new THREE.Scene();
  private veilCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private veilMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  // The silver / golden lining (fx.clouds.rim), uniforms shared with the puffs' material.
  private rimU = { uRim: { value: 0 }, uRimColor: { value: new THREE.Color('#ffb866') }, uSunView: { value: new THREE.Vector3(0, 0, 1) } };
  private sunWorld = new THREE.Vector3(0, 0, 1);
  // "Only the globe": the shadows cut at the disc's circle (layer metres), radius 0 = no disc.
  private clip: QuadsClip = { uDiscC: { value: new THREE.Vector2() }, uDiscR: { value: 0 } };

  constructor(look: Clouds, color: string) { this.look = look; this.color = color; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.quads = cloudQuads(cloudTexture(), this.look.color || this.color, 80, this.clip);
    this.scene.add(this.quads.group);
    this.puffs = cloudPuffs(cloudTexture(), 2000);
    liningOn(this.puffs.group.cloudMaterial as THREE.Material, this.rimU);
    this.scene.add(this.puffs.group);
    this.slabs = cloudSlabs();
    this.scene.add(this.slabs.group);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#8a97a8', 1.6));
    this.sunLight = new THREE.DirectionalLight('#fff4e0', 1.2);
    this.sunLight.position.set(0, -1, 1);
    this.scene.add(this.sunLight);
    this.veilScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.veilMat));
    this.recentre();
    map.on('moveend', this.onMove);
  }

  onRemove() {
    this.map?.off('moveend', this.onMove);
    this.quads?.dispose();
    this.puffs?.dispose();
    this.slabs?.dispose();
    this.veilMat.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  setLook(look: Clouds, color: string) { this.look = look; this.color = color; this.rimU.uRim.value = this.sun.altitude > -1 ? look.rim ?? 0 : 0; this.rimU.uRimColor.value.set(rimColorFor(this.sun.altitude, look.rimColor)); this.quads?.setColor(look.color || color); this.map?.triggerRepaint(); }
  /** The sun for the shadows and the sky's tint for the clouds (each applyTime). */
  setSun(azimuth: number, altitude: number, color: string) {
    this.sun = { azimuth, altitude }; this.color = color;
    { const a = (azimuth * Math.PI) / 180, e = (altitude * Math.PI) / 180; this.sunWorld.set(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)).normalize(); }
    this.rimU.uRimColor.value.set(rimColorFor(altitude, this.look.rimColor));
    this.rimU.uRim.value = altitude > -1 ? this.look.rim ?? 0 : 0;
    if (!this.look.color) this.quads?.setColor(color);
    const az = (azimuth * Math.PI) / 180, el = (Math.max(5, altitude) * Math.PI) / 180;
    this.sunLight?.position.set(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    if (this.sunLight) this.sunLight.intensity = altitude > 0 ? 1.2 : 0.15;
    this.map?.triggerRepaint();
  }
  /** The ground height (above the sea) the shadows lie on. */
  setGround(m: number) { this.ground = m; }
  /** Where the field's origin is (the water mirrors the same clouds, placed in its own frame from here). */
  centreLngLat(): [number, number] { return this.centre; }

  private onMove = () => {
    const m = this.map; if (!m) return;
    const c = m.getCenter(); const [lng, lat] = this.centre;
    if (c.distanceTo({ lng, lat } as never) > RADIUS_M * 0.3) this.recentre();
  };

  private recentre() {
    const m = this.map; if (!m) return;
    const c = m.getCenter();
    this.centre = [c.lng, c.lat];
    localFrame(c, this.origin);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.quads || this.look.mode === 'off' || dropped(this.map, 3)) return;
    if (!this.puffs) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // The field is in metres from the layer's origin; the view centre in that frame drifts as the map pans (until the
    // next re-centre), so the clouds are asked around it.
    const m = this.map!;
    const c = m.getCenter();
    const [cx, cy] = localFrame(this.centre)(c.lng, c.lat);
    const t = this.reducedMotion ? 0 : animSeconds();
    const disc = discOf(m);
    let list, lift = this.look.altitude - this.ground;
    if (disc) {
      const [dx, dy] = localFrame(this.centre)(disc.centre[0], disc.centre[1]);
      const look = this.look as Clouds & DiscClouds;
      list = discCloudsAt(dx, dy, disc.radius, t, look, this.ground);
      lift = look.discAltitude ?? 140;
      this.clip.uDiscC.value.set(dx, dy); this.clip.uDiscR.value = disc.radius;
    } else {
      list = thin(cloudsAround(cx, cy, RADIUS_M, t, this.look), densityAt(tierQualityLevel(m)));
      this.clip.uDiscR.value = 0;
    }
    const colour = this.look.color || this.color;
    // The shadows from the flat quads; the clouds themselves from the puffs.
    this.quads.set(list, shadowOffset(this.sun.azimuth, this.sun.altitude, lift), 'z', this.ground, tierQualityLevel(m) >= 2 ? 0 : this.look.shadows, false);
    // F22: the plates or the puffs, never both.
    const slabs = this.look.style === 'slabs';
    this.puffs?.sync(slabs ? [] : list, 'z', this.look, colour);
    this.slabs?.sync(slabs ? list : [], 'z', this.look, colour);
    const h = m.getContainer().clientHeight || 1080;
    const metresPerPixel = (78271.51696 * Math.cos((c.lat * Math.PI) / 180)) / Math.pow(2, m.getZoom());
    const distance = (0.5 * h / Math.tan(FOV / 2)) * metresPerPixel;
    const pitch = (m.getPitch() * Math.PI) / 180, bearing = (m.getBearing() * Math.PI) / 180;
    this.camera.position.set(cx - Math.sin(bearing) * distance * Math.sin(pitch), cy - Math.cos(bearing) * distance * Math.sin(pitch), this.ground + distance * Math.cos(pitch));
    this.camera.up.set(0, 0, 1);
    this.camera.lookAt(cx, cy, this.ground);
    this.camera.updateMatrixWorld(true);
    // The Sun in the camera's view space, for the lining (the puffs are lit in view space).
    this.rimU.uSunView.value.copy(this.sunWorld).transformDirection(this.camera.matrixWorldInverse);
    // A throw inside a custom layer costs the WebGL context: the puffs fail soft, the map stays.
    try { this.puffs?.update(this.camera, t); } catch (e) { console.warn('clouds: puffs off', e); this.puffs?.dispose(); this.scene.remove(this.puffs!.group); this.puffs = undefined; }
    const vp = new THREE.Matrix4().fromArray(Array.from(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>));
    this.camera.projectionMatrix.copy(vp.multiply(this.origin).multiply(this.camera.matrixWorld));
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    // #248: inside the deck the frame whitens with the clouds' own colour, by the real coverage; nothing above or below.
    const veil = disc ? 0 : deckVeil(this.camera.position.z, this.look.altitude, this.look.thickness, this.look.coverage) * this.look.opacity * 1.6;
    if (veil > 0.01) {
      this.veilMat.color.set(colour);
      this.veilMat.opacity = Math.min(0.9, veil);
      this.renderer.render(this.veilScene, this.veilCamera);
    }
    if (this.look.drift > 0 && !this.reducedMotion) m.triggerRepaint();
  }
}

/** Adds the lining to the puffs' material after its own compile hook (pmndrs CloudMaterial's opacity): in view
 *  space, the view towards the fragment against the Sun's direction, a tight lobe over a broad one, more on thin edges
 *  (core/clouds.ts rimGain, its TypeScript twin). With uRim 0 the colour is unchanged. */
export function liningOn(material: THREE.Material, u: { uRim: { value: number }; uRimColor: { value: THREE.Color }; uSunView: { value: THREE.Vector3 } }) {
  const own = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    own(shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = 'uniform float uRim; uniform vec3 uRimColor; uniform vec3 uSunView;\n' + shader.fragmentShader.replace(
      'gl_FragColor = vec4(outgoingLight, diffuseColor.a * vOpacity);',
      `gl_FragColor = vec4(outgoingLight, diffuseColor.a * vOpacity);
       if (uRim > 0.0) { float c = max(dot(normalize(-vViewPosition), normalize(uSunView)), 0.0);
         float g = uRim * (pow(c, 6.0) * 0.8 + pow(c, 2.0) * 0.2) * (0.35 + 0.65 * (1.0 - clamp(gl_FragColor.a, 0.0, 1.0)));
         gl_FragColor.rgb += uRimColor * g; }`);
  };
  material.customProgramCacheKey = () => 'od-cloud-lining';
  material.needsUpdate = true;
}
