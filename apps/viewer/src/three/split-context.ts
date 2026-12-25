// What makes each half of the split screen recognisable as the same corridor: the river (the basemap's own
// OpenStreetMap waterway lines, class river, as loaded in view), a few place names (the basemap's own `place` points,
// by name) and two or three small arrows of the half's direction of travel. Drawn by the traffic layer in its half,
// under the scenario, with the same shifted view (three/traffic-sumo-layer.ts). Flat on the ground: the split's
// camera is north up and looks straight down.
import * as THREE from 'three';
import type { Map as MLMap } from 'maplibre-gl';
import { vectorSource } from '../map/streets';
import { linesOf } from '../core/tiles';

export const SPLIT_PLACES = ['Florești', 'Mănăștur', 'Grigorescu', 'Centru'];
const RIVER = '#2b5f93', INK = '#e9e4d8';

/** A flat ribbon `w` m wide along a polyline (local metres). */
function ribbon(pts: [number, number][], w: number, z: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / L) * w / 2, ny = ((bx - ax) / L) * w / 2;
    pos.push(ax + nx, ay + ny, z, ax - nx, ay - ny, z, bx + nx, by + ny, z, bx + nx, by + ny, z, ax - nx, ay - ny, z, bx - nx, by - ny, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** A name as a flat label `height` m tall, north up, centred on its point. */
function label(text: string, height: number): THREE.Mesh {
  const px = 64, c = document.createElement('canvas'), g = c.getContext('2d')!;
  g.font = `600 ${px}px Inter, system-ui, sans-serif`;
  const tw = Math.ceil(g.measureText(text).width) + 24;
  c.width = tw; c.height = px + 24;
  g.font = `600 ${px}px Inter, system-ui, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.lineWidth = 10; g.strokeStyle = 'rgba(8,10,16,0.9)'; g.strokeText(text, tw / 2, c.height / 2);
  g.fillStyle = INK; g.fillText(text, tw / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((height * tw) / c.height, height), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  return mesh;
}

/** An arrow `size` m long pointing `bearing` degrees from north. */
function arrow(size: number, bearing: number): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(0, size / 2); s.lineTo(size * 0.32, -size / 2); s.lineTo(0, -size * 0.28); s.lineTo(-size * 0.32, -size / 2); s.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, toneMapped: false }));
  m.rotation.z = (-bearing * Math.PI) / 180;
  return m;
}

/** The context of one half: the river, the names and the arrows along `arrows` (lng / lat) pointing `bearing`. */
export function splitContext(m: MLMap, toLocal: (lng: number, lat: number) => [number, number], arrows: [number, number][], bearing: number, metresPerPx: number, rivers?: [number, number][][]): THREE.Group {
  const group = new THREE.Group();
  const src = vectorSource(m);
  if (src) {
    const river = new THREE.MeshBasicMaterial({ color: RIVER, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, toneMapped: false });
    // The Someș whole, one continuous line: OSM's own river ways (data/<place>/traffic/rivers.json), not the tiles
    // loaded in view (they came in pieces).
    for (const w of rivers ?? []) group.add(new THREE.Mesh(ribbon(w.map(([x, y]) => toLocal(x, y)), 4 * metresPerPx, 0), river));
    if (!rivers?.length) {
      const seen = new Set<string>();
      for (const f of m.querySourceFeatures(src, { sourceLayer: 'waterway' })) {
        if (f.properties?.class !== 'river') continue;
        for (const line of linesOf(f.geometry)) {
          const k = `${line[0][0].toFixed(5)},${line[0][1].toFixed(5)},${line.length}`;
          if (seen.has(k)) continue; seen.add(k);
          group.add(new THREE.Mesh(ribbon(line.map(([x, y]) => toLocal(x as number, y as number)), 4 * metresPerPx, 0), river));
        }
      }
    }
    const named = new Set<string>();
    for (const f of m.querySourceFeatures(src, { sourceLayer: 'place' })) {
      const name = String(f.properties?.name ?? f.properties?.['name:latin'] ?? '');
      if (!SPLIT_PLACES.includes(name) || named.has(name) || f.geometry.type !== 'Point') continue;
      named.add(name);
      const [x, y] = toLocal(...(f.geometry.coordinates as [number, number]));
      const l = label(name, 20 * metresPerPx); l.position.set(x, y, 1); group.add(l);
    }
  }
  for (const at of arrows) { const [x, y] = toLocal(at[0], at[1]); const a = arrow(52 * metresPerPx, bearing); a.position.set(x, y, 2); group.add(a); }
  return group;
}

let riverFile: Promise<[number, number][][] | null> | null = null;
/** The rivers' OSM ways for the split (loaded once). */
export function loadRivers(url: string): Promise<[number, number][][] | null> {
  riverFile ??= fetch(url).then((r) => (r.ok ? r.json() : null)).then((j) => (j ? (j.ways as { coords: [number, number][] }[]).map((w) => w.coords) : null)).catch(() => null);
  return riverFile;
}
