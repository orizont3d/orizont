// The space around the globe: a Three.js layer on MapLibre's own WebGL context. In globe projection
// MapLibre's mainMatrix projects the unit sphere to clip space, so the meshes here live in that space: the night
// side darkened from the real sun (the original globe's terminator), a cool fresnel rim on the planet and an atmosphere halo
// around it, warm where the terminator crosses the limb. Drawn only while the map is (mostly) a globe.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { cameraFromMatrix, gmst, moonEquatorial, skyToEarth, subsolarPoint, toUnitSphere } from './globe-math';
import { animSeconds } from '../core/anim-clock';
import { nextFrame } from '../map/frame-cap';
import { equatorial, LOOK, PLANETS } from './planets';
import { disposeScene, mapRenderer, releaseMapRenderer, withSettings } from './renderers';
import { loadCatalogue, starGeometry } from './star-catalog';
import { prefersReducedMotion } from '../core/motion';
import { moonPhase } from '../core/moon-phase';
import { GLOBE_VERT, HALO_FRAG, SKIN_FRAG, SKY_VERT, SKY_FRAG, STAR_VERT, STAR_FRAG, MOON_VERT, MOON_FRAG, BODY_VERT, BODY_FRAG } from './space-shaders';
import { earthTexture } from '../core/earth-textures';
import { startCloudsOn } from '../core/start-credit';

export interface SpaceColors { rim: string; warm: string; night: string }
/** The atmosphere's look: the rim at the planet's edge (rimA) and at the halo's outer edge (rimB, empty = rimA),
 *  the limb's falloff power, its intensity and the halo's outer radius in planet radii. */
export interface AtmosphereLook {
  rimA: string; rimB: string; power: number; intensity: number; width: number;
  /** The clouds' opacity (0 = none) and how many minutes for a turn over the surface. */
  clouds: number; cloudTurn: number;
  /** The halo's strength on the night side (share of the day side's), the terminator's warm band, the lights' aura. */
  nightRim: number; mie: number; lightsGlow: number;
  /** The sky picture (NASA Deep Star Maps 2020) behind the planet; off: the catalogue's points alone. */
  skyMap: boolean;
}
const SHELL = 1.03;

export class SpaceLayer implements CustomLayerInterface {
  readonly id = 'three:space';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private inverse = new THREE.Matrix4();
  private uniforms: Record<string, THREE.IUniform>;
  private skin?: THREE.Mesh;
  private clouds?: THREE.Mesh;
  private cloudUniforms = { uClouds: { value: null as THREE.Texture | null }, uSun: { value: new THREE.Vector3(0, 0, 1) }, uFade: { value: 1 }, uShift: { value: 0 }, uOpacity: { value: 0.8 }, uMoonLit: { value: 0.5 } };
  private cloudTurn = 40;
  private stars?: THREE.Points;
  private moon?: THREE.Mesh;
  private bodies?: THREE.Points;
  /** The moment shown; null = now, live. */
  private when: Date | null = null;
  private starUniforms = { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uFade: { value: 1 } };
  /** The sky picture (NASA Deep Star Maps 2020) behind the planet; the catalogue's points step back once it is there. */
  private sky?: THREE.Mesh;
  private skyUniforms = { uSky: { value: null as THREE.Texture | null }, uFade: { value: 1 } };
  private skyMapOn = true;
  private cloudMat?: THREE.MeshStandardMaterial;
  private sunLight?: THREE.DirectionalLight;
  private reducedMotion = prefersReducedMotion();
  private debugOnly: string | null = null;

  /** Called once, after the first frame with both textures: the globe can be shown. */
  onReady?: () => void;
  private readyFired = false;

  constructor(colors: SpaceColors, only: string | null = null, look?: AtmosphereLook) {
    this.uniforms = {
      uShell: { value: 1 },
      uRimOuter: { value: new THREE.Color(colors.rim) },
      uPower: { value: 3 },
      uIntensity: { value: 0.85 },
      uOuter: { value: SHELL },
      uNightRim: { value: 0.06 },
      uMie: { value: 0.8 },
      uCamera: { value: new THREE.Vector3(0, 0, 5) },
      uSun: { value: new THREE.Vector3(0, 0, 1) },
      uRim: { value: new THREE.Color(colors.rim) },
      uWarm: { value: new THREE.Color(colors.warm) },
      uNight: { value: new THREE.Color(colors.night) },
      uFade: { value: 1 },
      uSkinFade: { value: 1 },
      uFlat: { value: 0 },
      uDay: { value: null },
      uNightLights: { value: null },
      uGlow: { value: null },
      uWater: { value: null },
      uLightsGlow: { value: 0.6 },
    };
    // Raw sRGB values in, raw out (the shader writes straight to the map's framebuffer, no colour management). Raw
    // sRGB values in, raw out (the shader writes straight to the map's framebuffer, no colour management).
    const load = (url: string, key: 'uDay' | 'uNightLights' | 'uGlow' | 'uWater') => new THREE.TextureLoader().load(url, (tex) => {
      tex.colorSpace = THREE.NoColorSpace;
      tex.anisotropy = 8;
      this.uniforms[key].value = tex;
      this.map?.triggerRepaint();
    });
    load(`${import.meta.env.BASE_URL}textures/earth-day.jpg`, 'uDay');
    load(`${import.meta.env.BASE_URL}textures/night.jpg`, 'uNightLights');
    load(`${import.meta.env.BASE_URL}textures/earth-night-glow.jpg`, 'uGlow');
    load(`${import.meta.env.BASE_URL}textures/earth-water.png`, 'uWater');
    const halo = new THREE.Mesh(new THREE.SphereGeometry(SHELL, 96, 64), new THREE.ShaderMaterial({
      vertexShader: GLOBE_VERT, fragmentShader: HALO_FRAG, uniforms: this.uniforms,
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    // The skin keeps the planet's own radius (uShell scales only the halo).
    const skinUniforms = { ...this.uniforms, uFade: this.uniforms.uSkinFade, uShell: { value: 1 } };
    // The skin writes depth and draws first: the halo's far half, behind the planet, then fails the depth test
    // (MapLibre's own globe does not write depth, so nothing else would hide it).
    const skin = new THREE.Mesh(new THREE.SphereGeometry(1.0015, 160, 120), new THREE.ShaderMaterial({
      vertexShader: GLOBE_VERT, fragmentShader: SKIN_FRAG, uniforms: skinUniforms,
      transparent: true, depthWrite: true, depthTest: true,
    }));
    skin.renderOrder = 0;
    halo.renderOrder = 1;
    // The clouds: just above the skin, tested against its depth (the far half hides behind the planet).
    this.cloudUniforms.uSun = this.uniforms.uSun as { value: THREE.Vector3 };
    // The original globe's clouds: a standard material with the RGBA cloud map at opacity 0.4 on a shell
    // at 1.01, under an ambient light of 2 and a directional light of 1.2 from the Sun, tone-mapped (ACES) and
    // encoded to sRGB as R3F does by default; the warm sheen on the day side comes from that.
    this.cloudMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.4, depthWrite: false });
    // L6: the public build never loads the clouds (no confirmed source); without the texture the shell stays hidden.
    if (startCloudsOn()) new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${earthTexture('clouds-start')}`, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; this.cloudMat!.map = tex; this.cloudMat!.needsUpdate = true; this.cloudUniforms.uClouds.value = tex; this.map?.triggerRepaint(); });
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.01, 160, 120), this.cloudMat);
    this.sunLight = new THREE.DirectionalLight('#ffffff', 1.2);
    this.scene.add(this.sunLight, new THREE.AmbientLight('#ffffff', 2));
    clouds.renderOrder = 0.5;
    clouds.visible = false;
    this.clouds = clouds;
    this.skin = skin;
    // Debugging aid: `?space=skin` or `?space=halo` draws only that part; `?space=flat` draws the skin without the sun.
    if (only === 'skin' || only === 'flat') halo.visible = false;
    if (only === 'halo') skin.visible = false;
    if (look) this.setLook(look, colors.rim);
    if (only === 'flat') this.uniforms.uFlat.value = 1;
    this.debugOnly = only;
    this.scene.add(halo, skin, clouds);
    if (only === 'skin' || only === 'halo' || only === 'flat') clouds.visible = false;
    this.loadStars();
    this.loadSky();
    const moonTex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}space/moon.jpg`, (t) => { t.colorSpace = THREE.NoColorSpace; this.map?.triggerRepaint(); });
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(0.27, 64, 48), new THREE.ShaderMaterial({
      vertexShader: MOON_VERT, fragmentShader: MOON_FRAG, uniforms: { uMoon: { value: moonTex }, uSun: this.uniforms.uSun, uFade: this.uniforms.uFade },
    }));
    this.moon.renderOrder = 3;
    if (only === 'skin' || only === 'halo' || only === 'flat') this.moon.visible = false;
    this.scene.add(this.moon);
    this.addBodies();
  }

  /** The Sun and the seven planets as points; their directions are set every frame (cheap: eight positions). */
  private addBodies() {
    const ids = ['sun', ...PLANETS] as const;
    const g = new THREE.BufferGeometry();
    const color = new Float32Array(ids.length * 3), size = new Float32Array(ids.length);
    ids.forEach((id, i) => {
      const c = new THREE.Color(id === 'sun' ? '#ffe2a8' : LOOK[id].color);
      color.set([c.r, c.g, c.b], i * 3);
      size[i] = id === 'sun' ? 16 : LOOK[id].size;
    });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ids.length * 3), 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.bodies = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexShader: BODY_VERT, fragmentShader: BODY_FRAG, uniforms: { uPixelRatio: this.starUniforms.uPixelRatio, uFade: this.starUniforms.uFade },
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    }));
    this.bodies.frustumCulled = false;
    this.bodies.renderOrder = -1;
    if (this.debugOnly === 'skin' || this.debugOnly === 'halo' || this.debugOnly === 'flat') this.bodies.visible = false;
    this.scene.add(this.bodies);
  }

  private placeBodies(date: Date) {
    if (!this.bodies) return;
    const attr = this.bodies.geometry.getAttribute('position') as THREE.BufferAttribute;
    (['sun', ...PLANETS] as const).forEach((id, i) => {
      const q = equatorial(id, date);
      attr.setXYZ(i, ...toUnitSphere(q.ra * 15, q.dec));
    });
    attr.needsUpdate = true;
    this.bodies.rotation.y = -gmst(date) * Math.PI / 180;
  }

  /** The sky picture: loaded once, drawn first and without depth, turning with the stars (the same frame). */
  private loadSky() {
    new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/starmap_4k.jpg`, (tex) => {
      tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
      this.skyUniforms.uSky.value = tex;
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 64), new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: this.skyUniforms, side: THREE.BackSide, depthWrite: false, depthTest: false }));
      this.sky.frustumCulled = false;
      this.sky.renderOrder = -2;
      this.sky.visible = this.skyMapOn && this.debugOnly !== 'skin' && this.debugOnly !== 'flat';
      this.scene.add(this.sky);
      if (this.stars) this.stars.visible = this.stars.visible && !this.sky.visible;
      this.map?.triggerRepaint();
    });
  }

  /** The naked-eye stars, packed by pipeline/stars.py (8 bytes a star). */
  private async loadStars() {
    try {
      const cat = await loadCatalogue();
      if (!cat) return;
      // celestial frame: the sky as seen with GMST = 0; the points object turns by -GMST every frame
      const g = starGeometry(THREE, cat);
      this.stars = new THREE.Points(g, new THREE.ShaderMaterial({
        vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: this.starUniforms,
        transparent: true, depthWrite: false, depthTest: false,
        // add light and coverage alike, so a star on the transparent sky shows at its full brightness
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      }));
      // Drawn first, without depth: the opaque planet then covers the stars behind it.
      this.stars.frustumCulled = false;
      this.stars.renderOrder = -1;
      if (this.debugOnly === 'skin' || this.debugOnly === 'flat' || this.sky?.visible) this.stars.visible = false;
      this.scene.add(this.stars);
      this.map?.triggerRepaint();
    } catch { /* no stars: the page still has its own */ }
  }

  setDate(when: Date | null) {
    this.when = when;
    this.map?.triggerRepaint();
  }

  /** The two rim colours, the falloff, the intensity and the halo's width; empty colours = the theme's rim. */
  setLook(look: AtmosphereLook, rim: string) {
    this.skyMapOn = look.skyMap;
    if (this.sky) { this.sky.visible = look.skyMap && this.debugOnly !== 'skin' && this.debugOnly !== 'flat'; if (this.stars) this.stars.visible = !this.sky.visible && this.debugOnly !== 'skin' && this.debugOnly !== 'flat'; }
    (this.uniforms.uRim.value as THREE.Color).set(look.rimA || rim);
    (this.uniforms.uRimOuter.value as THREE.Color).set(look.rimB || look.rimA || rim);
    this.uniforms.uPower.value = Math.max(0.5, look.power);
    this.uniforms.uIntensity.value = Math.max(0, look.intensity);
    const outer = Math.min(1.6, Math.max(1.01, look.width));
    this.uniforms.uOuter.value = outer;
    this.uniforms.uShell.value = outer / SHELL;
    this.cloudUniforms.uOpacity.value = Math.max(0, Math.min(1, look.clouds));
    this.cloudTurn = Math.max(1, look.cloudTurn);
    this.uniforms.uNightRim.value = Math.max(0, Math.min(1, look.nightRim));
    this.uniforms.uMie.value = Math.max(0, look.mie);
    this.uniforms.uLightsGlow.value = Math.max(0, look.lightsGlow);
    this.map?.triggerRepaint();
  }

  setColors(colors: SpaceColors) {
    (this.uniforms.uRim.value as THREE.Color).set(colors.rim);
    (this.uniforms.uRimOuter.value as THREE.Color).set(colors.rim);
    (this.uniforms.uWarm.value as THREE.Color).set(colors.warm);
    (this.uniforms.uNight.value as THREE.Color).set(colors.night);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
  }

  onRemove() {
    disposeScene(this.scene);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const data = args.defaultProjectionData;
    const fade = data.projectionTransition;
    if (!this.renderer || fade <= 0.01) return;
    const m = data.mainMatrix as unknown as ArrayLike<number>;
    this.camera.projectionMatrix.fromArray(Array.from(m));
    this.inverse.copy(this.camera.projectionMatrix).invert();
    this.camera.projectionMatrixInverse.copy(this.inverse);
    (this.uniforms.uCamera.value as THREE.Vector3).fromArray(cameraFromMatrix(this.inverse.elements));
    const now = this.when ?? new Date();
    const sun = subsolarPoint(now);
    (this.uniforms.uSun.value as THREE.Vector3).fromArray(toUnitSphere(sun.lng, sun.lat));
    // The night's clouds are lit by the Moon, by its phase at that moment (0 new .. 1 full).
    this.cloudUniforms.uMoonLit.value = moonPhase(now).lit;
    // The sky turns over the Earth with sidereal time; the Moon sits in its real direction, closer than to scale.
    if (this.stars) this.stars.rotation.y = -gmst(now) * Math.PI / 180;
    // The original globe's parallax: the sky turns by 2 % of the camera's turn, so it all but stays with the screen (not with
    // the planet); the camera's yaw and pitch from where it stands over the globe.
    if (this.sky) { const cam = this.uniforms.uCamera.value as THREE.Vector3; const yaw = Math.atan2(cam.x, cam.z), pitch = Math.asin(Math.max(-1, Math.min(1, cam.y / cam.length()))); this.sky.rotation.set(-0.98 * -pitch, -0.98 * yaw, 0, 'YXZ'); this.skyUniforms.uFade.value = fade; }
    this.placeBodies(now);
    if (this.moon) {
      const mq = moonEquatorial(now);
      const at = skyToEarth(mq.ra, mq.dec, now);
      this.moon.position.fromArray(toUnitSphere(at.lng, at.lat)).multiplyScalar(14);
      this.moon.lookAt(0, 0, 0);
    }
    this.starUniforms.uFade.value = fade;
    // The map's own pixel ratio (the export and the quality governor change it), not the screen's.
    this.starUniforms.uPixelRatio.value = this.map?.getPixelRatio() ?? (window.devicePixelRatio || 1);
    if (!this.reducedMotion) { this.starUniforms.uTime.value = animSeconds(); nextFrame(this.map); }
    this.uniforms.uFade.value = fade;
    // The 4096 px textures are the planet seen from space; closer than zoom ~5 the map's own tiles take over.
    const zoom = this.map?.getZoom() ?? 0;
    const skinFade = fade * (1 - Math.min(1, Math.max(0, (zoom - 3.6) / 1.6)));
    this.uniforms.uSkinFade.value = skinFade;
    if (this.skin && this.debugOnly !== 'halo') this.skin.visible = skinFade > 0.01 && !!this.uniforms.uDay.value && !!this.uniforms.uNightLights.value;
    // The clouds fade with the skin (closer in, the map's own tiles take over) and turn with the shared clock.
    if (this.clouds && !this.debugOnly) {
      this.clouds.visible = !!this.skin?.visible && this.cloudUniforms.uOpacity.value > 0 && !!this.cloudUniforms.uClouds.value;
      const t = this.reducedMotion ? 0 : animSeconds();
      this.cloudUniforms.uFade.value = skinFade;
      this.cloudUniforms.uShift.value = (t / (this.cloudTurn * 60)) % 1;
      // The shell turns as the original globe's does (its mesh rotation), the Sun's light set where the Sun is.
      this.clouds.rotation.y = this.cloudUniforms.uShift.value * Math.PI * 2;
      this.sunLight?.position.copy(this.uniforms.uSun.value as THREE.Vector3);
      if (!this.reducedMotion) nextFrame(this.map);
    }
    this.renderer.resetState();
    // R3F's defaults, for the clouds' standard material (the shaders write raw): ACES filmic, sRGB out; on the map's
    // shared renderer only for this draw (withSettings puts the other layers' defaults back after).
    // MapLibre writes its own globe depth, in its own depth range: our planet would fail against it on part of the
    // sphere and the dark base map would show through. The space layer only runs on the start screen, with no 3D
    // layers under it, so it owns the depth buffer: clear it, then the skin and the halo sort among themselves.
    this.renderer.state.buffers.depth.setClear(1);
    this.renderer.clearDepth();
    const r = this.renderer;
    withSettings(r, { toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace, sortObjects: true }, () => r.render(this.scene, this.camera));
    if (!this.readyFired && (this.skin?.visible || this.debugOnly === 'halo')) { this.readyFired = true; this.onReady?.(); }
  }
}
