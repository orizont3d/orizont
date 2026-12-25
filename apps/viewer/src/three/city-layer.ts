// The lit windows of the city at night: the walls of the buildings in view, rebuilt when the map settles,
// drawn by Three.js on MapLibre's context in front of the map's own extrusions. A procedural shader draws floors and
// windows at real sizes (3.2 m storeys, 1.4 m windows every 3 m); each window is on or off by a stable random draw
// against the share of windows lit at that hour; most are warm, some cool. Known heights get the whole facade, unknown
// ones only the ground floor (we know a building is there, not how tall it is).
import { roadHeights } from '../core/drape';
import { DRAPE_FLAG } from '../core/drape-flag';
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { buildEdges, buildWalls, partyWalls, seedOf, type Ring } from './walls';
import { animSeconds, exporting } from '../core/anim-clock';
import { buildLamps, buildRibbons, lampPoints, roadWidth, trafficFlow, type RoadLine } from './roads';
import { finestFeatures, polygonsOf, linesOf, type TileTagged } from '../core/tiles';
import { onTileCut } from '../core/tile-cut';
import { fxDefaults, windowRect, type FxValues } from '../core/fx';
import { BLOOM_LAYER, BLOOM_MASK, bloomSources } from './bloom-layer';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { Ink } from '../core/ink';
import { localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { prefersReducedMotion } from '../core/motion';
import { historicBuilding, litWindowsHeight, materialIndex, wallTopOf } from '../core/building-look';
import { INK_VERT, INK_FRAG, WINDOW_VERT, WINDOW_FRAG, ROAD_VERT, ROAD_FRAG, LAMP_VERT, LAMP_FRAG } from './city-shaders';
import { aerialUniforms, applyAerial, applyAerialSun, setEye } from './aerial';
import type { SunwardUniformValues } from '../core/aerial-sun';
import { windowsGain } from '../fx/lights-on';
import { bounceNow } from '../fx/bounce';
import { roomsNow } from '../fx/rooms';
import { WET_STREETS, wetUniforms, type WetStreetsLook } from '../core/wet-streets';
import { trafficBandsShown } from '../core/cars';
import { hourlyBandsCut, hourlyBandsHidden, trafficVersion } from '../core/traffic-source';
import { cutSimulated } from './traffic-ribbons';
import { buildingStyleDefaults, drawnStyle, styleMoves, type BuildingStyle, type DrawnStyle } from '../core/building-style';
import { applyStyle, buildShell, shellGeometry, studMesh, studPlaces, styleMaterial, styleUniforms, tickStyle, STUD_FRAG, STUD_VERT, type StyleBuilding } from './building-style';
import { buildDue, movedByStory } from './city-build-due';

const WET_POOL = 1.8;

export class CityLayer implements CustomLayerInterface {
  readonly id = 'three:city';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private edges?: THREE.LineSegments;
  private edgeMaterial = new THREE.LineBasicMaterial({ color: '#4fa3b4', transparent: true, opacity: 0.55, depthWrite: false });
  private origin = new THREE.Matrix4();
  private uniforms = {
    uShare: { value: 0.4 }, uNight: { value: 1 }, uWarm: { value: new THREE.Color('#ffd166') }, uCool: { value: new THREE.Color('#b4c3f3') },
    uCell: { value: new THREE.Vector2(3, 3.2) }, uWin: { value: new THREE.Vector4(0.27, 0.73, 0.28, 0.75) }, uCoolShare: { value: 0.18 },
    uGlow: { value: 0.55 }, uGlowFalloff: { value: 9 }, uFlicker: { value: 0.15 }, uFarGain: { value: 1.25 }, ...aerialUniforms(),
    // #169: the warm bounce on the walls' feet (fx/bounce.ts), none unless the lot sets it.
    uBounce: { value: 0 }, uBounceBand: { value: 9 }, uBounceColor: { value: new THREE.Color('#ffd166') },
    // #179: the rooms behind the lit windows (fx/rooms.ts), none unless the lot sets it.
    uRoom: { value: 0 }, uRoomMix: { value: 0.85 },
  };
  private lampLook = fxDefaults().lamps;
  // Ink (M6): on, the walls are paper with a tone and the edges are fat black lines; the sun comes from applyTime.
  private ink: Ink | null = null;
  private inkUniforms = { uSun: { value: new THREE.Vector3(0, 0, 1) }, uPaper: { value: new THREE.Color('#faf8f2') }, uInk: { value: new THREE.Color('#111111') }, uCell: { value: 6 }, uPattern: { value: 0 }, uThresholds: { value: new THREE.Vector3(0.25, 0.55, 0.8) } };
  private inkMaterial = new THREE.ShaderMaterial({ vertexShader: INK_VERT, fragmentShader: INK_FRAG, uniforms: this.inkUniforms, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private fatEdges?: LineSegments2;
  private fatMaterial = new LineMaterial({ color: 0x111111, linewidth: 1.2, worldUnits: false, depthWrite: false, transparent: true });
  // The step's one object (F14): the chosen building's corners and roof outline as a fat line in the accent.
  private chosenId: string | null = null;
  private chosenEdges?: LineSegments2;
  private chosenMaterial = new LineMaterial({ color: 0xffc53d, linewidth: 3, worldUnits: false, depthWrite: false, transparent: true });
  private material = new THREE.ShaderMaterial({
    vertexShader: WINDOW_VERT, fragmentShader: WINDOW_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  private sourceKey: string;
  private roadSource?: string;
  private roads?: THREE.Mesh;
  private reducedMotion = prefersReducedMotion();
  private roadUniforms = { uStreamGain: { value: 1 }, uTime: { value: 0 }, uShare: { value: 0.3 }, uSlot: { value: 18 }, uNight: { value: 1 }, uWarm: { value: new THREE.Color('#ffd166') }, uCool: { value: new THREE.Color('#d2ffff') },
    // The wet asphalt's streaks (core/wet-streets.ts); the lamps' colour is the lamps' own uniform.
    uWet: { value: 0 }, uWetLen: { value: WET_STREETS.length }, uWetLamps: { value: 0 }, uLampSpacing: { value: 30 }, uLampColor: { value: new THREE.Color('#ffd166') }, uSheen: { value: 0 }, uSheenColor: { value: new THREE.Color('#000000') } };
  private wetLook: WetStreetsLook = { ...WET_STREETS };
  /** The wet streaks' uniforms from the look, the night and whether the lamps are drawn. */
  private applyWet() {
    const u = this.roadUniforms, w = wetUniforms(this.wetLook, this.roadUniforms.uNight.value);
    u.uWet.value = w.wet; u.uWetLen.value = w.length; u.uWetLamps.value = this.roadEffects.lamps ? w.lamps : 0;
    u.uLampSpacing.value = Math.max(1, this.lampLook.spacing); u.uLampColor.value.copy(this.lampUniforms.uWarm.value);
    u.uSheen.value = w.sheen; if (this.wetLook.sheen) u.uSheenColor.value.set(this.wetLook.sheen);
  }
  private pace = 1;
  private lastFrame = 0;
  private baseShare = 0.4;
  private roadMaterial = new THREE.ShaderMaterial({
    vertexShader: ROAD_VERT, fragmentShader: ROAD_FRAG, uniforms: this.roadUniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
  });
  private lamps?: THREE.Mesh;
  private lampUniforms = { uNight: { value: 1 }, uWarm: { value: new THREE.Color('#ffd166') }, uPool: { value: 0.22 }, uBloomPass: { value: 0 } };
  private lampMaterial = new THREE.ShaderMaterial({
    vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG, uniforms: this.lampUniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
  });
  private roadEffects: { traffic: boolean; lamps: boolean } = { traffic: false, lamps: false };
  // The roofs: on, the walls stop at a drawn roof's eave; with the parts, a building drawn by them is skipped (its
  // outline is hidden, its windows would float).
  private roofs: 'off' | 'roofs' | 'parts' = 'off';
  private edgesOn = true;
  // Wet asphalt: after real rain, the lamps' pools on the street brighter, as the wet road reflects them.
  private wet = false;
  private poolOpacity = fxDefaults().lamps.poolOpacity;

  // Buildings drawn by another layer: no windows on their hidden walls.
  private hidden = new Set<string>();
  setHidden(ids: string[]) {
    const next = new Set(ids);
    if (next.size === this.hidden.size && ids.every((id) => this.hidden.has(id))) return;
    this.hidden = next; this.lastKey = ''; this.build();
  }

  /** The chosen building's edges in `color`, `width` px wide (0 or a null id: none). */
  setChosen(id: string | null, color: string, width: number) {
    this.chosenMaterial.color.set(color);
    this.chosenMaterial.linewidth = width;
    const want = width > 0 ? id : null;
    if (want === this.chosenId) { this.map?.triggerRepaint(); return; }
    this.chosenId = want; this.lastKey = ''; this.build();
  }

  /** The streets wet after real rain, or dry. */
  setWet(wet: boolean) {
    if (wet === this.wet) return;
    this.wet = wet;
    this.lampUniforms.uPool.value = this.poolOpacity * (wet ? WET_POOL : 1);
    this.map?.triggerRepaint();
  }
  private rebuild = () => this.build();
  // Tiles of the buildings or the roads that arrived since the last build: the first ones in are often coarse parents,
  // so the geometry is rebuilt (at the next idle) once the finer ones land, not only when the view moves.
  private tiles = 0;
  private onTile = (e: { sourceId?: string; tile?: unknown }) => {
    if (e.tile && (e.sourceId === this.sourceKey || e.sourceId === this.roadSource)) this.tiles++;
  };

  // A camera the story moves is noted here, and render builds the ink walls for it during the move
  // (three/city-build-due.ts); a gesture waits for idle.
  private storyMoved = false;
  private builtAt = 0;
  private onMove = (e: { originalEvent?: unknown }) => { if (movedByStory(e)) this.storyMoved = true; };
  private sourceLoaded() { try { return !!this.map?.isSourceLoaded(this.sourceKey); } catch { return false; } }

  /** The lit windows and the building edges (off: only the traffic and the lamps, e.g. on the civic theme). */
  private windows: boolean;
  // The volumes layer draws the lit windows on the facade itself (fx.realFacade); this
  // layer's window mesh then stays hidden (the edges, the traffic and the lamps are still its own).
  private elsewhere = false;
  setWindowsElsewhere(on: boolean) { if (on === this.elsewhere) return; this.elsewhere = on; this.map?.triggerRepaint(); }

  constructor(sourceKey: string, colors: { warm: string; cool: string; edge?: string }, roads?: { source: string; traffic: boolean; lamps: boolean }, windows = true) {
    this.sourceKey = sourceKey;
    this.windows = windows;
    this.roadSource = roads?.source;
    if (roads) this.roadEffects = { traffic: roads.traffic, lamps: roads.lamps };
    this.lightColors(colors);
    if (colors.edge) this.edgeMaterial.color.set(colors.edge);
  }

  /** The warm light of the lamps, the traffic and the windows, and the windows' cool one. */
  private lightColors(colors: { warm: string; cool: string }) {
    this.lampUniforms.uWarm.value.set(colors.warm);
    this.roadUniforms.uWarm.value.set(colors.warm);
    this.uniforms.uWarm.value.set(colors.warm);
    this.uniforms.uCool.value.set(colors.cool);
  }

  /** The theme's warm / cool light colours (the windows, the traffic, the lamps) and whether the windows are drawn. */
  setColors(colors: { warm: string; cool: string }, windows: boolean) {
    this.lightColors(colors);
    this.windows = windows;
    this.map?.triggerRepaint();
  }

  /** The windows' own colours, after setColors; the lamps and the traffic keep theirs. */
  setWindowColors(warm: string, cool: string) {
    this.uniforms.uWarm.value.set(warm);
    this.uniforms.uCool.value.set(cool);
    this.map?.triggerRepaint();
  }

  /** The look tokens (fx.windows, fx.lamps, fx.edges): uniforms at once; the lamps' places and sizes at the next build. */
  /** Lit windows only on the buildings with a known height (fx.windows.knownOnly). */
  private knownOnly = false;
  setLook(fx: FxValues) {
    const w = fx.windows, u = this.uniforms;
    { const ko = !!(w as { knownOnly?: boolean }).knownOnly; if (ko !== this.knownOnly) { this.knownOnly = ko; this.lastKey = ''; this.build(); } }
    u.uCell.value.set(w.spacing, w.storey);
    u.uWin.value.set(...windowRect(w));
    u.uCoolShare.value = w.coolShare; u.uGlow.value = w.glow; u.uGlowFalloff.value = w.glowFalloff; u.uFlicker.value = w.flicker; u.uFarGain.value = w.farGain;
    applyAerial(this.uniforms, fx.aerial);
    this.poolOpacity = fx.lamps.poolOpacity;
    this.roadUniforms.uStreamGain.value = fx.trafficGain;
    this.lampUniforms.uPool.value = this.poolOpacity * (this.wet ? WET_POOL : 1);
    const roofs = fx.roofs.enabled ? (fx.roofs.parts ? 'parts' : 'roofs') : 'off';
    if (JSON.stringify(fx.lamps) !== JSON.stringify(this.lampLook) || roofs !== this.roofs) { this.lampLook = { ...fx.lamps }; this.roofs = roofs; this.lastKey = ''; this.build(); }
    this.edgeMaterial.color.set(fx.edges.color);
    this.edgeMaterial.opacity = fx.edges.opacity;
    this.edgesOn = fx.edges.enabled;
    this.wetLook = { ...WET_STREETS, ...(fx.wetStreets ?? {}) }; this.applyWet();
    this.map?.triggerRepaint();
  }

  /** The ink look (fx.ink) and the sun's direction in the local frame; null turns the ink off. */
  setInk(ink: Ink | null, sun?: [number, number, number]) {
    const was = !!this.ink;
    this.ink = ink && ink.enabled ? ink : null;
    if (sun) this.inkUniforms.uSun.value.set(sun[0], sun[1], sun[2]);
    if (this.ink) {
      const u = this.inkUniforms;
      u.uPaper.value.set(this.ink.paper); u.uInk.value.set(this.ink.lineColor); u.uCell.value = this.ink.toneScale;
      u.uPattern.value = this.ink.tone === 'dots' ? 0 : this.ink.tone === 'hatch' ? 1 : 2;
      u.uThresholds.value.set(...this.ink.thresholds);
      this.fatMaterial.color.set(this.ink.lineColor); this.fatMaterial.linewidth = this.ink.lineWidth;
    }
    if (this.mesh) this.mesh.material = this.ink ? this.inkMaterial : this.material;
    if (was !== !!this.ink) { this.lastKey = ''; this.build(); }
    this.map?.triggerRepaint();
  }

  // The building style kit (fx.buildingStyle; core/building-style.ts). Off: no mesh, no uniform, no draw.
  private styleLook: BuildingStyle = buildingStyleDefaults();
  private styleDrawn: DrawnStyle = 'off';
  private styleUniforms = styleUniforms();
  private styleMaterial = styleMaterial(this.styleUniforms);
  private styleMesh?: THREE.Mesh;
  private studUniforms = { uSun: this.styleUniforms.uSun, uRelief: { value: 0.35 }, uStrength: this.styleUniforms.uStrength };
  private studMaterial = new THREE.ShaderMaterial({ vertexShader: STUD_VERT, fragmentShader: STUD_FRAG, uniforms: this.studUniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  private studs?: THREE.InstancedMesh;
  /** How many studs are drawn (the tests' and &perf=1's number). */
  get studCount() { return this.studs?.count ?? 0; }

  /** The style kit's look (fx.buildingStyle), the buildings' color mode (a style with colors of its own gives way
   *  to a data coding) and the sun in the local frame. The numbers are uniforms; the style itself, the brick's module
   *  and the studs' budget build the shell again. */
  setBuildingStyle(look: BuildingStyle, extrusionMode: string, sun?: [number, number, number]) {
    const drawn = drawnStyle(look, extrusionMode), was = this.styleLook;
    const again = drawn !== this.styleDrawn || (drawn === 'brick' && (look.brick.module !== was.brick.module || look.brick.studs !== was.brick.studs || look.brick.maxStuds !== was.brick.maxStuds || look.brick.studsFromZoom !== was.brick.studsFromZoom));
    this.styleLook = look; this.styleDrawn = drawn;
    if (sun) this.styleUniforms.uSun.value.set(sun[0], sun[1], sun[2]);
    applyStyle(this.styleUniforms, look, drawn, this.reducedMotion);
    this.studUniforms.uRelief.value = look.brick.relief;
    if (again) { this.lastKey = ''; this.build(); }
    this.map?.triggerRepaint();
  }

  /** The shell and the studs of the style in use, from the buildings just gathered (nearest first); none when off. */
  private buildStyle(buildings: StyleBuilding[], zoom: number) {
    if (this.styleMesh) { this.scene.remove(this.styleMesh); this.styleMesh.geometry.dispose(); this.styleMesh = undefined; }
    if (this.studs) { this.scene.remove(this.studs); this.studs.geometry.dispose(); this.studs.dispose(); this.studs = undefined; }
    if (this.styleDrawn === 'off') return;
    // The flat roofs only for the rainbow (it colors them) and the toon (it lightens them), and only where no drawn roof
    // stands on the walls.
    const flat = this.roofs === 'off';
    this.styleMesh = new THREE.Mesh(shellGeometry(buildShell(buildings, (this.styleDrawn === 'rainbow' || this.styleDrawn === 'toon') && flat)), this.styleMaterial);
    this.styleMesh.frustumCulled = false; this.styleMesh.renderOrder = -0.5;
    this.scene.add(this.styleMesh);
    const b = this.styleLook.brick;
    if (this.styleDrawn === 'brick' && b.studs && flat && zoom >= b.studsFromZoom) {
      const places = studPlaces(buildings, b.module, b.maxStuds);
      if (places.length) { this.studs = studMesh(places, b.module, this.studMaterial); this.studs.renderOrder = -0.4; this.scene.add(this.studs); }
    }
  }

  setPoolBlend(max: boolean) {
    const eq = max ? THREE.MaxEquation : THREE.AddEquation;
    if (this.lampMaterial.blendEquation === eq) return;
    this.lampMaterial.blendEquation = eq; this.lampMaterial.needsUpdate = true; this.map?.triggerRepaint();
  }

  /** The hour's share of lit windows and how dark it is (0 by day: no layer cost). */
  /** The haze's colour for the aerial perspective: the sky palette's fog colour of the moment. */
  /** The haze toward the sun (core/aerial-sun.ts); null = off. */
  setAerialSun(v: SunwardUniformValues | null) { applyAerialSun(this.uniforms, v); this.map?.triggerRepaint(); }
  setSky(fog: string) { this.uniforms.uFogColor.value.set(fog); this.map?.triggerRepaint(); }

  setTime(share: number, night: number, traffic = 0.3) {
    this.baseShare = share;
    this.uniforms.uShare.value = share;
    this.uniforms.uNight.value = night;
    this.roadUniforms.uShare.value = traffic;
    const flow = trafficFlow(traffic);
    this.pace = flow.pace;
    this.roadUniforms.uSlot.value = flow.slot;
    this.roadUniforms.uNight.value = night;
    this.lampUniforms.uNight.value = night;
    this.styleUniforms.uNight.value = night;
    this.applyWet();
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    map.on('sourcedata', this.onTile);
    map.on('move', this.onMove);
    this.build();
    this.bloomSource = { scene: this.scene, origin: this.origin };
    bloomSources.add(this.bloomSource);
  }

  private bloomSource?: { scene: THREE.Scene; origin: THREE.Matrix4 };

  onRemove() {
    if (this.bloomSource) bloomSources.delete(this.bloomSource);
    this.map?.off('idle', this.rebuild);
    this.map?.off('sourcedata', this.onTile);
    this.map?.off('move', this.onMove);
    this.mesh?.geometry.dispose();
    this.material.dispose();
    this.roads?.geometry.dispose();
    this.roadMaterial.dispose();
    this.lamps?.geometry.dispose();
    this.lampMaterial.dispose();
    this.chosenEdges?.geometry.dispose();
    this.chosenMaterial.dispose();
    this.styleMesh?.geometry.dispose(); this.styleMaterial.dispose();
    if (this.studs) { this.studs.geometry.dispose(); this.studs.dispose(); }
    this.studMaterial.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** The walls of the buildings in view, in metres around the view's centre (float64 origin, float32 offsets). */
  private lastKey = '';
  private build() {
    const m = this.map;
    if (!m || !m.getSource(this.sourceKey) || m.getZoom() < 14) { if (this.mesh) this.mesh.visible = false; if (this.edges) this.edges.visible = false; if (this.styleMesh) this.styleMesh.visible = false; if (this.studs) this.studs.visible = false; return; }
    const c = m.getCenter();
    // The walls, the streams and the lamps stand on
    // queryTerrainElevation (e4db54ee), so a change of the terrain (another exaggeration from step to step, or the DEM's
    // tiles refined under the same view) must build them again; same centre and zoom used to keep the old ground.
    const t = m.getTerrain(), g0 = t ? Math.round(m.queryTerrainElevation(c) ?? 0) : 0;
    // And what the traffic scenario draws beside these ribbons (core/traffic-source.ts): another answer, another
    // build.
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())},${this.tiles},${t ? `${t.source}:${t.exaggeration}:${g0}` : 'flat'},tr${trafficVersion(m)}${this.styleDrawn === 'brick' && this.styleLook.brick.studs && m.getZoom() >= this.styleLook.brick.studsFromZoom ? ',studs' : ''}`;
    if (key === this.lastKey && this.mesh) { this.mesh.visible = true; if (this.edges) this.edges.visible = true; if (this.styleMesh) this.styleMesh.visible = true; if (this.studs) this.studs.visible = true; return; }
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    // Only what is on screen (with a margin), nearest to the centre first: querySourceFeatures returns every loaded tile,
    // the whole island at low zoom, and the cap must not drop the buildings in front of the camera.
    const b = m.getBounds();
    const padX = (b.getEast() - b.getWest()) * 0.15, padY = (b.getNorth() - b.getSouth()) * 0.15;
    const inView = (lng: number, lat: number) => lng > b.getWest() - padX && lng < b.getEast() + padX && lat > b.getSouth() - padY && lat < b.getNorth() + padY;
    const seen = new Set<string>();
    const found: { ring: Ring; holes?: Ring[]; known: boolean; cut?: boolean[]; height: number; lit: number; seed: number; d: number; pier: number; ground: number }[] = [];
    const chosen: typeof found = [];
    for (const f of finestFeatures(m, this.sourceKey, 'buildings')) {
      const id = String(f.properties?.id ?? f.id ?? '');
      const polys = polygonsOf(f.geometry);
      const first = (polys[0]?.[0]?.[0] ?? null) as [number, number] | null;
      if (!id || !first || !inView(first[0], first[1])) continue;
      // A building cut by tile edges comes in pieces with the same id: keep every piece, drop only exact repeats.
      const piece = `${id}@${first[0].toFixed(6)},${first[1].toFixed(6)}`;
      if (seen.has(piece)) continue;
      seen.add(piece);
      if (this.roofs === 'parts' && f.properties?.parts === 1) continue;
      if (this.hidden.has(id)) continue;
      // The walls and their edges end where the
      // extrusion does, at the eave of a drawn roof (core/building-look.ts wallTopOf), the inferred gable's included.
      const height = wallTopOf(f.properties ?? {}, this.roofs !== 'off');
      const known = typeof f.properties?.h === 'number' ? height : null;
      const levels = typeof f.properties?.levels === 'number' ? (f.properties.levels as number) * 3.2 : null;
      // A historic building gets no lit windows: we do not know where they are.
      const lit = this.knownOnly ? litWindowsHeight(f.properties ?? {}, height, true) : historicBuilding(f.properties) ? 0 : known ?? levels ?? 3.2;
      // Corner piers of 0.6 m on masonry; a curtain wall (OSM building:material=glass) runs to its corners.
      const pier = materialIndex(f.properties?.material) === 3 ? 0 : 0.6;
      // On 3D terrain MapLibre lifts its extrusions onto the
      // ground, but these walls, the edges, the streams and the lamps stood at sea level, hundreds of metres under the
      // city (Cluj-Napoca ~340 m, x1.3): every fragment failed the depth test. The ground's height under the building,
      // as three/volumes-layer.ts and the other Three layers take it; 0 without terrain (nothing changes there).
      const ground = m.getTerrain() ? m.queryTerrainElevation(first) ?? 0 : 0;
      for (const poly of polys) {
        const lngLat = poly[0] as [number, number][], tt = f as typeof f & TileTagged;
        const ring = lngLat.map(([x, y]) => toLocal(x, y));
        // No outline along a tile's clip line (dotted lines on the roofs and the ground there).
        const cut = tt._z === undefined ? undefined : lngLat.slice(0, -1).map((a, i) => onTileCut(a, lngLat[i + 1], tt._z!, tt._x!, tt._y!));
        // The courtyards, for the flat roofs and the studs; only gathered while a style is on.
        const holes = this.styleDrawn === 'off' || poly.length < 2 ? undefined : poly.slice(1).map((h) => (h as [number, number][]).map(([x, y]) => toLocal(x, y)));
        found.push({ ring, holes, known: known !== null, cut, height, lit: Math.min(lit, height), seed: seedOf(id), d: Math.hypot(ring[0][0], ring[0][1]), pier, ground });
        if (id === this.chosenId) chosen.push(found[found.length - 1]);
      }
    }
    const buildings = found.sort((p, q) => p.d - q.d).slice(0, 8000);
    this.buildRoads(m, toLocal, inView);
    const party = partyWalls(buildings.map((b) => b.ring));
    const w = buildWalls(buildings.map((b, i) => ({ ...b, party: party[i] })));
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(w.positions, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(w.uvs, 2));
    geom.setAttribute('aSeed', new THREE.BufferAttribute(w.seeds, 1));
    geom.setAttribute('aLit', new THREE.BufferAttribute(w.floors, 1));
    geom.setAttribute('aEdge', new THREE.BufferAttribute(w.edges, 4));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; this.mesh.visible = true; }
    else { this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.mesh.layers.enable(BLOOM_LAYER); this.scene.add(this.mesh); }
    this.buildStyle(buildings, m.getZoom());
    // Precise edges: the corners and roof outlines of the same buildings, a fine cool line day and night.
    const edgePositions = buildEdges(buildings);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    if (this.edges) { this.edges.geometry.dispose(); this.edges.geometry = eg; this.edges.visible = true; }
    else { this.edges = new THREE.LineSegments(eg, this.edgeMaterial); this.edges.frustumCulled = false; this.scene.add(this.edges); }
    // Ink: the same edges as fat lines (pixels wide), instead of the 1 px cool ones.
    if (this.fatEdges) { this.scene.remove(this.fatEdges); this.fatEdges.geometry.dispose(); this.fatEdges = undefined; }
    if (this.ink) {
      const fg = new LineSegmentsGeometry();
      fg.setPositions(edgePositions);
      this.fatEdges = new LineSegments2(fg, this.fatMaterial);
      this.fatEdges.frustumCulled = false;
      this.scene.add(this.fatEdges);
    }
    if (this.mesh) this.mesh.material = this.ink ? this.inkMaterial : this.material;
    // The chosen one's edges, kept apart from the cap of 8000 (it is lit even when far from the centre).
    if (this.chosenEdges) { this.scene.remove(this.chosenEdges); this.chosenEdges.geometry.dispose(); this.chosenEdges = undefined; }
    if (chosen.length) {
      const cg = new LineSegmentsGeometry();
      cg.setPositions(buildEdges(chosen));
      this.chosenEdges = new LineSegments2(cg, this.chosenMaterial);
      this.chosenEdges.frustumCulled = false;
      this.chosenEdges.renderOrder = 2;
      this.scene.add(this.chosenEdges);
    }
    // local metres -> mercator units, around the origin; y flips (mercator y grows southward)
    m.triggerRepaint();
  }

  /** The basemap's roads in view as ribbons (transportation layer of the OpenMapTiles schema). */
  private buildRoads(m: MLMap, toLocal: (lng: number, lat: number) => [number, number], inView: (lng: number, lat: number) => boolean) {
    if (!this.roadSource || !m.getSource(this.roadSource)) return;
    const lines: RoadLine[] = [];
    const seen = new Set<string>();
    for (const f of finestFeatures(m, this.roadSource, 'transportation')) {
      const width = roadWidth(String(f.properties?.class ?? ''));
      if (!width || (f.properties?.brunnel === 'tunnel')) continue;
      const parts = linesOf(f.geometry);
      for (const part of parts) {
        const p0 = part[0] as [number, number];
        if (!p0 || !inView(p0[0], p0[1])) continue;
        const key = `${p0[0].toFixed(6)},${p0[1].toFixed(6)},${part.length}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // On 3D terrain the streams and the lamps sit on the ground, as the module's roads do (they were at sea
        // level). A bridge's stream runs between the ground at its ends (core/drape.ts), not down to the river under
        // it.
        const coords = (part as [number, number][]).map(([x, y]) => toLocal(x, y));
        // (behind core/drape-flag.ts: off, every vertex on its own ground, as before)
        const z = !m.getTerrain() ? undefined
          : DRAPE_FLAG.enabled ? roadHeights(coords, part as [number, number][], f.properties?.brunnel as string | undefined, (lng, lat) => m.queryTerrainElevation([lng, lat])) ?? undefined
          : (part as [number, number][]).map(([lng, lat]) => m.queryTerrainElevation([lng, lat]) ?? 0);
        lines.push({ coords, width, seed: seedOf(key), z });
      }
      if (lines.length > 6000) break;
    }
    if (this.roadEffects.traffic) {
      // Where the scenario draws its own edges and the streets beside it keep the hourly model
      // (fx.trafficScenario.rest 'model'), the simulated stretches are cut out of these ribbons, so no street is lit
      // twice. The lamps keep every road.
      const cut = hourlyBandsCut(m);
      const r = buildRibbons(cut ? cutSimulated(lines, cut.map((e) => e.map(([lng, lat]) => toLocal(lng, lat)))) : lines);
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(r.positions, 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(r.uvs, 2));
      geom.setAttribute('aSeed', new THREE.BufferAttribute(r.seeds, 1));
      geom.setAttribute('aWidth', new THREE.BufferAttribute(r.widths, 1));
      if (this.roads) { this.roads.geometry.dispose(); this.roads.geometry = geom; }
      else { this.roads = new THREE.Mesh(geom, this.roadMaterial); this.roads.frustumCulled = false; this.roads.renderOrder = -1; this.roads.layers.enable(BLOOM_LAYER); this.scene.add(this.roads); }
    }
    if (this.roadEffects.lamps) {
      const l = buildLamps(lampPoints(lines, this.lampLook.spacing), this.lampLook.pool, this.lampLook.head, this.lampLook.headHeight);
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(l.positions, 3));
      geom.setAttribute('aCorner', new THREE.BufferAttribute(l.corners, 2));
      geom.setAttribute('aKind', new THREE.BufferAttribute(l.kinds, 1));
      geom.setAttribute('aSeed', new THREE.BufferAttribute(l.seeds, 1));
      if (this.lamps) { this.lamps.geometry.dispose(); this.lamps.geometry = geom; }
      else {
        this.lamps = new THREE.Mesh(geom, this.lampMaterial); this.lamps.frustumCulled = false; this.lamps.renderOrder = -2; this.lamps.layers.enable(BLOOM_LAYER);
        this.lamps.onBeforeRender = (_r, _s, cam) => { this.lampUniforms.uBloomPass.value = cam.layers.mask === BLOOM_MASK ? 1 : 0; };
        this.scene.add(this.lamps);
      }
    }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    // The ink look during a flight and on every export frame: built before the frame is drawn, not at the idle after it.
    if (this.renderer && this.ink) {
      const now = performance.now();
      if (buildDue({ ink: true, exporting: exporting(), sourceLoaded: exporting() && this.sourceLoaded(), movedByStory: this.storyMoved, sinceBuildMs: now - this.builtAt })) { this.storyMoved = false; this.builtAt = now; this.build(); }
    }
    if (!this.renderer || !this.mesh?.visible) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return; // not on the globe
    // Windows only at night; the edges whenever fx.edges is on (not only with the windows, so a day theme's
    // buildings keep their outline against a pale ground); in ink, the paper walls and the fat edges instead.
    this.mesh.visible = this.ink ? true : this.windows && !this.elsewhere && this.uniforms.uNight.value > 0.01;
    if (this.edges) this.edges.visible = this.edgesOn && !this.ink;
    if (this.fatEdges) { this.fatEdges.visible = !!this.ink; this.fatMaterial.resolution.set(this.renderer.domElement.width, this.renderer.domElement.height); }
    if (this.chosenEdges) this.chosenMaterial.resolution.set(this.renderer.domElement.width, this.renderer.domElement.height);
    this.uniforms.uShare.value = this.baseShare * windowsGain();
    { const r = roomsNow(); this.uniforms.uRoom.value = r.depth; this.uniforms.uRoomMix.value = r.mix; }
    { const b = bounceNow(); this.uniforms.uBounce.value = b.strength; this.uniforms.uBounceBand.value = b.band; if (b.color) this.uniforms.uBounceColor.value.set(b.color); else this.uniforms.uBounceColor.value.copy(this.uniforms.uWarm.value); }
    setLayerCamera(this.camera, args, this.origin);
    setEye(this.uniforms, this.camera);
    this.renderer.resetState();
    // Where the cars are drawn as objects (fx.cars, from CARS_ONLY_ZOOM), the moving bands are not: on the street only
    // the real cars, never both at once (the bands stay on the overview steps). Nor while the traffic scenario is
    // drawn with the streets beside it left unlit (fx.trafficScenario.rest 'none').
    if (this.roads) this.roads.visible = trafficBandsShown(!!this.map?.getLayer('three:cars'), this.map?.getZoom() ?? 0) && !hourlyBandsHidden(this.map);
    if (this.roads) {
      // Live: the streams advance with the time between frames; in an export: their place is a function of the frame's
      // time alone (the same clip on every render).
      if (exporting()) { if (!this.reducedMotion) this.roadUniforms.uTime.value = animSeconds() * this.pace; }
      else {
        const now = animSeconds();
        const dt = this.lastFrame ? Math.min(0.1, now - this.lastFrame) : 0;
        this.lastFrame = now;
        if (!this.reducedMotion) this.roadUniforms.uTime.value += dt * this.pace;
      }
    }
    if (this.lamps) this.lamps.visible = this.lampUniforms.uNight.value > 0.1;
    // Its clock is the animation's (the export's frame time), still with reduced motion.
    const styleMoving = this.styleDrawn !== 'off' && styleMoves(this.styleLook, this.styleDrawn, this.reducedMotion);
    if (this.styleDrawn !== 'off') tickStyle(this.styleUniforms, this.styleLook, animSeconds(), this.reducedMotion);
    this.renderer.render(this.scene, this.camera);
    this.mesh.visible = true;
    if ((this.roads?.visible && !this.reducedMotion) || styleMoving) this.map?.triggerRepaint();
  }
}
