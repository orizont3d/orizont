// The sensors as fireflies (core/fireflies.ts) in the map's WebGL context: one glowing sprite per firefly,
// in the theme's life colour, streaming downwind from each air sensor in view, the number from its PM2.5. Positions
// on the shared clock (the export's frame time while exporting); still under reduced motion. From zoom 14.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { countFor, fireflyAt, fireflyHover, greenPoints, rnd, type FirefliesLook } from '../core/fireflies';
import { prefersReducedMotion } from '../core/motion';
import { drawLayer, localFrame } from './layer-camera';
import { nextFrame } from '../map/frame-cap';
import { mapRenderer, releaseMapRenderer } from './renderers';
import type { Sensor } from './sensor-spheres-layer';

const MIN_ZOOM = 14;

function glowSprite(): THREE.Texture {
  const s = 64; const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d')!; const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class FirefliesLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private points?: THREE.Points;
  private at: { x: number; y: number; z: number; seed: number }[] = [];
  private mat: THREE.PointsMaterial;
  private look: FirefliesLook;
  private wind: [number, number];
  private colour = new THREE.Color();
  private still = prefersReducedMotion();
  private sensors: Sensor[];

  /** The green areas (lng / lat polygons) the generic fireflies hover over, instead of the sensors. */
  private greens?: [number, number][][][];

  constructor(sensors: Sensor[], look: FirefliesLook, wind: [number, number], opts: { id?: string; greens?: [number, number][][][] } = {}) {
    this.sensors = sensors; this.look = look; this.wind = wind;
    this.id = opts.id ?? 'three:fireflies'; this.greens = opts.greens;
    this.mat = new THREE.PointsMaterial({ size: look.size, sizeAttenuation: true, map: glowSprite(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true });
    this.colour.set(look.color || '#d2fa23');
  }

  /** New green polygons (the basemap's parks in a new view, or another file). */
  setGreens(greens: [number, number][][][]) { this.greens = greens; this.build(); }

  setLook(look: FirefliesLook, wind: [number, number]) { this.look = look; this.wind = wind; this.mat.size = look.size; this.colour.set(look.color || '#d2fa23'); this.build(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); map.on('moveend', this.build); this.build(); }
  onRemove() { this.map?.off('moveend', this.build); this.points?.geometry.dispose(); this.mat.map?.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build = () => {
    const m = this.map;
    if (!m) return;
    if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); this.points = undefined; }
    this.at = [];
    if (m.getZoom() < MIN_ZOOM) { m.triggerRepaint(); return; }
    const b = m.getBounds();
    const toLocal = localFrame(m.getCenter(), this.origin);
    if (this.greens) {
      // Over the green areas in view, a few per hectare (core/fireflies.ts greenPoints), on the ground.
      const near = this.greens.filter((p) => p[0]?.some(([lng, lat]) => b.contains([lng, lat])));
      const local = near.map((p) => p.map((r) => r.map(([lng, lat]) => toLocal(lng, lat))));
      const ground = near.map((p) => m.queryTerrainElevation?.(p[0][0]) ?? 0);
      for (const g of greenPoints(local, this.look.perHa ?? 30, this.look.max ?? 240)) this.at.push({ x: g.x, y: g.y, z: ground[Math.floor((g.seed - 1) / 1009)] ?? 0, seed: g.seed });
    } else this.sensors.forEach((s, si) => {
      if (!b.contains([s.lng, s.lat])) return;
      const [x, y] = toLocal(s.lng, s.lat);
      const g = m.queryTerrainElevation?.([s.lng, s.lat]) ?? 0;
      const n = countFor(s.pm25, this.look);
      for (let i = 0; i < n; i++) this.at.push({ x, y, z: g, seed: si * 97 + i + 1 });
    });
    if (!this.at.length) { m.triggerRepaint(); return; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.at.length * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.at.length * 3), 3));
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.place(this.still ? 0 : animSeconds());
    m.triggerRepaint();
  };

  private place(t: number) {
    if (!this.points) return;
    const pos = this.points.geometry.getAttribute('position') as THREE.BufferAttribute, col = this.points.geometry.getAttribute('color') as THREE.BufferAttribute;
    this.at.forEach((a, i) => {
      const f = this.greens ? fireflyHover(a.seed, t + rnd(a.seed, 0) * 100, this.look) : fireflyAt(a.seed, t + rnd(a.seed, 0) * 100, this.wind, this.look);
      pos.setXYZ(i, a.x + f.x, a.y + f.y, a.z + f.z);
      col.setXYZ(i, this.colour.r * f.glow, this.colour.g * f.glow, this.colour.b * f.glow);
    });
    pos.needsUpdate = true; col.needsUpdate = true;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.points) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    if (!this.still) { this.place(animSeconds()); nextFrame(this.map); }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
