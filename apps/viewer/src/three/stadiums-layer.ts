// The stadiums (fx.stadiums, core/stadium.ts) in the map's WebGL context: one procedural model, built once per
// stadium from the same profiles and stretched to that stadium's mapped footprint: its centre, its bearing, its
// length and width, its pitch. Pale and bright on a night map; no crowd, no ball, no floodlight masts unless asked
// (none are mapped). A model, said so in the legend: only its place, direction and size are the data's.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { BOWL_PROFILE, PITCH, ROOF, SEATS_PROFILE, placeStadium, standRadius, type StadiumFootprint, type StadiumPlacement, type StadiumsLook } from '../core/stadium';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const SEGMENTS = 64;

/** Mown stripes and the lines, drawn once on a canvas (shared by the stadiums). */
// The grass colour from the look (fx.stadiums.grass), the
// stripes a shade apart; '' = the mown greens as before. One texture per colour.
const pitchTexs = new Map<string, THREE.Texture>();
function pitchTexture(grass = ''): THREE.Texture {
  const had = pitchTexs.get(grass);
  if (had) return had;
  const [dark, light] = grass ? [grass, new THREE.Color(grass).offsetHSL(0, 0, 0.03).getStyle()] : ['#2f9b4c', '#38ad57'];
  const c = document.createElement('canvas');
  c.width = 512; c.height = 332;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? dark : light; g.fillRect((i * c.width) / 12, 0, c.width / 12 + 1, c.height); }
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
  g.strokeRect(10, 10, c.width - 20, c.height - 20);
  g.beginPath(); g.moveTo(c.width / 2, 10); g.lineTo(c.width / 2, c.height - 10); g.stroke();
  g.beginPath(); g.arc(c.width / 2, c.height / 2, 44, 0, Math.PI * 2); g.stroke();
  g.strokeRect(10, c.height / 2 - 80, 80, 160);
  g.strokeRect(c.width - 90, c.height / 2 - 80, 80, 160);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  pitchTexs.set(grass, tex);
  return tex;
}

/** A lathe profile turned so the model's up is the layer's z (the layer's frame: x east, y north, z up). */
const lathe = (profile: [number, number][], depth: number) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(standRadius(r, depth), y)), SEGMENTS).rotateX(Math.PI / 2);

export class StadiumsLayer implements CustomLayerInterface {
  readonly id = 'three:stadiums';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private items: { place: StadiumPlacement; group: THREE.Group }[] = [];
  private stadiums: StadiumFootprint[];
  private look: StadiumsLook;

  constructor(stadiums: StadiumFootprint[], look: StadiumsLook) {
    this.stadiums = stadiums; this.look = look;
    this.scene.add(new THREE.HemisphereLight('#dfe9ff', '#2a3040', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(160, 120, 260);
    this.scene.add(sun);
  }

  setLook(look: StadiumsLook) { this.look = look; if (this.toLocal) this.build(); this.map?.triggerRepaint(); }

  private clear() {
    for (const it of this.items) {
      this.scene.remove(it.group);
      it.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    }
    this.items = [];
  }

  private build() {
    this.clear();
    const look = this.look;
    const color = new THREE.Color(look.color), seat = new THREE.Color(look.seat);
    const glow = Math.min(1, Math.max(0, look.glow));
    for (const s of this.stadiums) {
      const p = placeStadium(s, look);
      if (!p || !this.toLocal) continue;
      const group = new THREE.Group();
      const bowl = new THREE.Mesh(lathe(BOWL_PROFILE, p.depth), new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, emissive: color, emissiveIntensity: 0.6 * glow, side: THREE.DoubleSide }));
      group.add(bowl);
      const seats = new THREE.Mesh(lathe(SEATS_PROFILE, p.depth), new THREE.MeshStandardMaterial({ color: seat, roughness: 0.55, emissive: seat, emissiveIntensity: 0.5 * glow, side: THREE.DoubleSide }));
      seats.position.z = 0.6;
      group.add(seats);
      const inner = standRadius(ROOF.inner, p.depth);
      if (look.roof) {
        const roof = new THREE.Mesh(new THREE.RingGeometry(inner, ROOF.outer, SEGMENTS), new THREE.MeshStandardMaterial({ color, transparent: true, opacity: Math.min(1, Math.max(0.1, look.roofOpacity)), roughness: 0.3, emissive: color, emissiveIntensity: 0.7 * glow, side: THREE.DoubleSide, depthWrite: false }));
        roof.position.z = ROOF.y;
        group.add(roof);
      }
      if (look.rim) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(inner, ROOF.rim, 8, 96), new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color('#ffffff'), 0.5) }));
        rim.position.z = ROOF.y;
        group.add(rim);
      }
      if (look.masts) {
        const mastMat = new THREE.MeshStandardMaterial({ color: '#9aa6bb', metalness: 0.6, roughness: 0.4 });
        for (const [x, y] of [[-122, -92], [122, -92], [-122, 92], [122, 92]]) {
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 78, 8).rotateX(Math.PI / 2), mastMat.clone());
          mast.position.set(x, y, 39);
          group.add(mast);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 8), new THREE.MeshBasicMaterial({ color: '#fff6d8' }));
          lamp.position.set(x * 0.97, y * 0.97, 80);
          lamp.rotation.z = Math.atan2(y, x) + Math.PI / 2;
          group.add(lamp);
        }
      }
      const pitch = new THREE.Mesh(new THREE.PlaneGeometry(p.pitch[0] / p.sx, p.pitch[1] / p.sz), new THREE.MeshStandardMaterial({ map: pitchTexture(look.grass ?? ''), roughness: 0.9, emissive: '#ffffff', emissiveMap: pitchTexture(look.grass ?? ''), emissiveIntensity: 0.35 * glow }));
      pitch.position.z = PITCH.y;
      group.add(pitch);
      const [x, y] = this.toLocal(p.center[0], p.center[1]);
      group.position.set(x, y, 0);
      group.rotation.z = p.rotation;
      group.scale.set(p.sx, p.sz, p.sy);
      this.scene.add(group);
      this.items.push({ place: p, group });
    }
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    const first = this.stadiums.map((s) => placeStadium(s, this.look)).find((p) => !!p);
    if (!first) return;
    this.toLocal = localFrame({ lng: first.center[0], lat: first.center[1] }, this.origin);
    this.build();
  }

  onRemove() { this.clear(); releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined; this.toLocal = undefined; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.items.length) return;
    // Flat map only: on the way to the globe the local frame no longer holds.
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    for (const it of this.items) it.group.position.z = this.map?.queryTerrainElevation?.(it.place.center) ?? 0;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
