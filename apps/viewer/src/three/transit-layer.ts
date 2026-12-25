// How people travel in the utopian city. Trams on the basemap's real tram tracks (OpenMapTiles transportation,
// subclass tram: OSM railway=tram), electric buses on the main roads (primary, secondary, trunk; in the outer lane,
// both ways) and cyclists on the cycleways (subclass cycleway: OSM highway=cycleway, both ways). The lines are
// real; the vehicles, their number and their timing are illustrative (core/transit.ts, the note says so). Three
// instanced meshes in one layer (a tram section, a bus, a cyclist); a tram is three sections, each following the
// track on its own, so the articulated car bends in the curves. Moving on the animation clock; frozen with reduced
// motion (an export still moves).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap, MapGeoJSONFeature } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { finestFeatures, linesOf } from '../core/tiles';
import { BUS_LENGTH, busDirs, chainLines, hash2, pointAlong, TRAM_JOINT, TRAM_LENGTH, TRAM_SECTION, TRAM_SECTIONS, track, vehiclesOn, type Track, type TransitLook } from '../core/transit';
import { vectorSource } from '../map/streets';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { laneLayout, roadWidth } from './roads';
import { clashes, rideFrame, rideNow, yieldCar } from '../core/car-yield';
import { densify } from '../core/street-surface';
import { busGeometry, cyclistGeometry, tramSectionGeometry } from './transit-models';

const MAX_TRAM = 40 * TRAM_SECTIONS, MAX_BUS = 60, MAX_BIKE = 500;
const BUS_CLASSES = new Set(['primary', 'secondary', 'trunk']);
/** The cyclists' jackets (sober, a few bright): by each rider's seed. */
const JACKETS = ['#2f4a6b', '#d9d6cf', '#3d3f44', '#a8432f', '#5d7a4a', '#e0b23a', '#6f5a8a'];
/** The tram's and the bus's paint: a warm white (the glass and the panels keep their own colours). */
const TRAM_PAINT = '#f1efe9', BUS_PAINT = '#e9ece9';

interface Road { t: Track; side: number; /** Mapped one way: the buses run along its geometry only */ oneway: boolean }

export class TransitLayer implements CustomLayerInterface {
  readonly id = 'three:transit';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private trams: THREE.InstancedMesh;
  private buses: THREE.InstancedMesh;
  private bikes: THREE.InstancedMesh;
  private tramTracks: Track[] = [];
  private busRoads: Road[] = [];
  private cycleways: Track[] = [];
  private look: TransitLook;
  private lastKey = '';
  private mtx = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private zAxis = new THREE.Vector3(0, 0, 1);
  private col = new THREE.Color();

  constructor(look: TransitLook) {
    this.look = look;
    const sun = new THREE.DirectionalLight('#ffffff', 1.3); sun.position.set(-0.4, -0.5, 1);
    this.scene.add(sun, new THREE.AmbientLight('#ffffff', 0.95));
    const mesh = (g: THREE.BufferGeometry, n: number, paint?: string) => {
      const m = new THREE.InstancedMesh(g, this.mat, n);
      m.count = 0; m.frustumCulled = false;
      for (let i = 0; i < n; i++) m.setColorAt(i, this.col.set(paint ?? JACKETS[Math.floor(hash2(i, 0.37) * JACKETS.length)]));
      return m;
    };
    this.trams = mesh(tramSectionGeometry(), MAX_TRAM, TRAM_PAINT);
    this.buses = mesh(busGeometry(), MAX_BUS, BUS_PAINT);
    this.bikes = mesh(cyclistGeometry(), MAX_BIKE);
    this.scene.add(this.trams, this.buses, this.bikes);
  }

  setLook(look: TransitLook) { this.look = look; this.lastKey = ''; this.rebuild(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    for (const m of [this.trams, this.buses, this.bikes]) m.geometry.dispose();
    this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private rebuild = () => {
    const m = this.map;
    if (!m || m.getZoom() < this.look.minZoom) { this.tramTracks = []; this.busRoads = []; this.cycleways = []; return; }
    const c = m.getCenter();
    const ter = m.getTerrain(), g0 = ter ? Math.round(m.queryTerrainElevation(c) ?? 0) : 0;
    const key = `${c.lng.toFixed(4)},${c.lat.toFixed(4)},${Math.floor(m.getZoom())},${ter ? `${ter.source}:${ter.exaggeration}:${g0}` : 'flat'}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const src = vectorSource(m);
    if (!src) return;
    const toLocal = localFrame(c, this.origin);
    this.toLocal = toLocal;
    const groups = new Map<string, [number, number][][]>();
    const oneWay: { cls: string; pts: [number, number][] }[] = [];
    const add = (k: string, f: MapGeoJSONFeature) => { for (const p of linesOf(f.geometry)) { if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(p as [number, number][]); } };
    for (const f of finestFeatures(m, src, 'transportation')) {
      const p = f.properties ?? {};
      if (p.brunnel === 'tunnel') continue;
      const cls = String(p.class ?? ''), sub = String(p.subclass ?? '');
      if (sub === 'tram') add('tram', f);
      else if (sub === 'cycleway' || cls === 'cycleway') add('bike', f);
      else if (BUS_CLASSES.has(cls) && p.ramp !== 1) {
        // A one-way road keeps each piece in its own direction (never chained, chaining may turn a piece round)
        const ow = Number(p.oneway ?? 0);
        if (ow === 1 || ow === -1) { for (const q of linesOf(f.geometry)) { const pts = (q as [number, number][]).slice(); if (ow === -1) pts.reverse(); oneWay.push({ cls, pts }); } }
        else add(`bus:${cls}`, f);
      }
    }
    // The tile pieces chained in degrees (~0.7 m), then each line in local metres with the ground's height at its
    // points; the seed from the line's own place, so the same line keeps its vehicles under a moving camera.
    // Densified to ~6 m as the street surface, so the height follows the road
    // between the tile's vertices.
    const lines = (k: string) => chainLines(groups.get(k) ?? [], 1e-5).map((raw) => {
      const pts = densify(raw as [number, number][], 6 / 111320);
      const seed = hash2(Math.round(pts[0][0] * 1e4), Math.round(pts[0][1] * 1e4));
      return track(pts.map(([x, y]) => toLocal(x, y)), seed, pts.map((p) => m.queryTerrainElevation?.(p as [number, number]) ?? 0));
    });
    this.tramTracks = lines('tram');
    this.cycleways = lines('bike');
    this.busRoads = [];
    for (const cls of BUS_CLASSES) {
      const lay = laneLayout(roadWidth(cls) / 2);
      for (const t of lines(`bus:${cls}`)) this.busRoads.push({ t, side: lay.first + (lay.count - 1) * lay.width, oneway: false });
    }
    for (const o of oneWay) {
      if (o.pts.length < 2) continue;
      const pts = densify(o.pts, 6 / 111320), lay = laneLayout(roadWidth(o.cls) / 2);
      const seed = hash2(Math.round(pts[0][0] * 1e4), Math.round(pts[0][1] * 1e4));
      this.busRoads.push({ t: track(pts.map(([x, y]) => toLocal(x, y)), seed, pts.map((p) => m.queryTerrainElevation?.(p as [number, number]) ?? 0)), side: lay.first + (lay.count - 1) * lay.width, oneway: true });
    }
    m.triggerRepaint();
  };

  private put(mesh: THREE.InstancedMesh, n: number, x: number, y: number, z: number, heading: number) {
    this.q.setFromAxisAngle(this.zAxis, heading);
    this.mtx.compose(this.pos.set(x, y, z), this.q, this.one);
    mesh.setMatrixAt(n, this.mtx);
  }

  private toLocal?: (lng: number, lat: number) => [number, number];
  private place(t: number) {
    const L = this.look;
    // On the ride's steps the buses keep out of
    // the bike's lane as the cars do (core/car-yield.ts): a bus in it is not drawn on that step, none overlaps the bike.
    const rn = rideNow();
    const ride = rn && this.toLocal ? rideFrame(rn, this.toLocal) : null;
    const busHalf = { len: BUS_LENGTH / 2, wid: 1.3 };
    let nt = 0, nb = 0, nc = 0;
    // Trams: along each track, the three sections' centres one section and a joint apart, each with its own heading.
    for (const tr of this.tramTracks) {
      for (const s of vehiclesOn(tr.length, L.tramEvery, L.tramSpeed, t, tr.seed, TRAM_LENGTH)) {
        if (nt + TRAM_SECTIONS > MAX_TRAM) break;
        for (let k = 0; k < TRAM_SECTIONS; k++) {
          const p = pointAlong(tr, s + (k - (TRAM_SECTIONS - 1) / 2) * (TRAM_SECTION + TRAM_JOINT));
          this.put(this.trams, nt++, p.x, p.y, p.z, p.heading);
        }
      }
    }
    // Buses: both ways, in the outer lane.
    for (const r of this.busRoads) for (const dir of busDirs(r.oneway)) {
      for (const s of vehiclesOn(r.t.length, L.busEvery, L.busSpeed, t, r.t.seed + dir * 0.31, BUS_LENGTH)) {
        if (nb >= MAX_BUS) break;
        const p = pointAlong(r.t, s, r.side, dir);
        if (ride) {
          const hx = Math.cos(p.heading), hy = Math.sin(p.heading);
          if (yieldCar(ride, p.x, p.y, hx, hy, L.busSpeed).act !== 'keep' || clashes(p.x, p.y, hx, hy, ride.bx, ride.by, ride.hx, ride.hy, undefined, busHalf)) continue;
        }
        this.put(this.buses, nb++, p.x, p.y, p.z, p.heading);
      }
    }
    // Cyclists: both ways, 0.6 m right of the cycleway's axis.
    for (const cw of this.cycleways) for (const dir of [1, -1] as const) {
      for (const s of vehiclesOn(cw.length, L.bikeEvery, L.bikeSpeed, t, cw.seed + dir * 0.53, 2)) {
        if (nc >= MAX_BIKE) break;
        const p = pointAlong(cw, s, 0.6, dir);
        this.put(this.bikes, nc++, p.x, p.y, p.z, p.heading);
      }
    }
    for (const [mesh, n] of [[this.trams, nt], [this.buses, nb], [this.bikes, nc]] as const) {
      mesh.count = n;
      const im = mesh.instanceMatrix;
      im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true;
    }
  }

  private still = prefersReducedMotion();
  private frozen() { return this.still && !exporting(); }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map || this.map.getZoom() < this.look.minZoom) return;
    if (!this.tramTracks.length && !this.busRoads.length && !this.cycleways.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.place(this.frozen() ? 0 : animSeconds());
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.frozen()) this.map.triggerRepaint();
  }
}
