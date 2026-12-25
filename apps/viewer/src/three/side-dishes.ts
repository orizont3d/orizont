// The small saucers around the plate, a photograph cut to a circle on each and a toothpick flag with the dish's name.
// Built into the scene's table group, whose local frame is the layer's: meters, x east, y north, z up, the origin at
// the plate's center, the table's top at `tableZ`. Photos, not data. The update is a pure function of the clip time
// (no clock here). The group gets its own two lights (the layer's custom pass has none).
import * as THREE from 'three';
import { SIDE_DISHES, SIDE_DISHES_LOOK, SIDE_DISHES_TIMING, saucerPlaces, saucerState, type SideDishLook, type SideDishTiming } from '../core/side-dishes';

export interface SideDishesOptions {
  /** Height of the table's top in the group's frame, m. */
  tableZ?: number;
  /** Base URL of public/ (default Vite's BASE_URL). */
  base?: string;
  look?: SideDishLook;
  timing?: SideDishTiming;
  /** Called when a photo or the font arrives, so the host can ask for a new frame. */
  onLoad?: () => void;
}

export interface SideDishes {
  /** Sets every saucer for clip time `t` (s). */
  update(t: number): void;
  dispose(): void;
}

const CERAMIC = '#F4F1EA';

/** The saucer: a lathe of a shallow dish with a rim (unit radius, height in saucer radii). */
function saucerGeometry(): THREE.LatheGeometry {
  const pts = [[0, 0], [0.55, 0], [0.62, 0.015], [0.92, 0.075], [1.0, 0.11], [0.985, 0.125], [0.94, 0.11], [0.86, 0.07], [0.5, 0.045], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 48);
}

function flagTexture(name: string, sub: string | null, redraw: () => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d')!; g.clearRect(0, 0, 512, 192);
    g.fillStyle = '#FBF8F1'; g.fillRect(0, 0, 512, 192);
    g.fillStyle = '#2B2118'; g.fillRect(0, 0, 512, 8); g.fillRect(0, 184, 512, 8);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 82; g.font = `600 ${size}px Fraunces, Georgia, serif`;
    while (g.measureText(name).width > 460 && size > 30) { size -= 4; g.font = `600 ${size}px Fraunces, Georgia, serif`; }
    g.fillText(name, 256, sub ? 74 : 96);
    if (sub) { g.font = '600 40px Fraunces, Georgia, serif'; g.fillStyle = '#6B5A48'; g.fillText(sub, 256, 142); }
    tex.needsUpdate = true;
  };
  draw();
  try { void document.fonts?.load('600 40px Fraunces').then(() => { draw(); redraw(); }); } catch { /* the fallback serif stays */ }
  return tex;
}

export function buildSideDishes(group: THREE.Group, opt: SideDishesOptions = {}): SideDishes {
  const look = opt.look ?? SIDE_DISHES_LOOK, timing = opt.timing ?? SIDE_DISHES_TIMING, tableZ = opt.tableZ ?? 0;
  const base: string = opt.base ?? (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const redraw = () => opt.onLoad?.();
  const root = new THREE.Group(); root.name = 'side-dishes'; root.visible = false; group.add(root);
  const amb = new THREE.AmbientLight('#fff4e4', 1.5), sun = new THREE.DirectionalLight('#fff0dc', 2.2);
  sun.position.set(-1, 1.4, 2.2); root.add(amb, sun);
  const geo = saucerGeometry(), disposables: Array<{ dispose(): void }> = [geo];
  const places = saucerPlaces(SIDE_DISHES.length, look), loader = new THREE.TextureLoader();
  const stickGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6); stickGeo.rotateX(Math.PI / 2); stickGeo.translate(0, 0, 0.5);
  const flagGeo = new THREE.PlaneGeometry(1, 0.375), discGeo = new THREE.CircleGeometry(0.64, 64);
  disposables.push(stickGeo, flagGeo, discGeo);

  const items = SIDE_DISHES.map((d, i) => {
    const p = places[i], r = p.r, g = new THREE.Group(); g.position.set(p.x, p.y, tableZ); g.scale.setScalar(r);
    // the saucer; the lathe revolves about y, so it is turned up onto z
    const ceramic = new THREE.MeshStandardMaterial({ color: CERAMIC, roughness: 0.28, metalness: 0, transparent: true });
    const stickMat = new THREE.MeshStandardMaterial({ color: '#C9A26B', roughness: 0.8, transparent: true });
    const saucer = new THREE.Mesh(geo, ceramic); saucer.rotation.x = Math.PI / 2; g.add(saucer);
    const tex = loader.load(`${base.replace(/\/$/, '')}/textures/${d.photo}`, () => redraw());
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const discMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false });
    const disc = new THREE.Mesh(discGeo, discMat); disc.position.z = 0.052; g.add(disc); // the photo, a round decal on the dish's floor
    const stick = new THREE.Mesh(stickGeo, stickMat); stick.position.set(0.55, 0.1, 0.05); stick.scale.set(1, 1, 1.15); g.add(stick);
    const ftex = flagTexture(d.ro, d.hu && d.hu !== d.ro ? d.hu : null, redraw);
    const fm = new THREE.MeshBasicMaterial({ map: ftex, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const flag = new THREE.Mesh(flagGeo, fm); flag.position.set(0.55 + 0.5, 0.1, 1.05); flag.scale.setScalar(1);
    // upright, its face to the south (the camera's side)
    flag.rotation.set(Math.PI / 2, 0, 0); g.add(flag);
    disposables.push(tex, discMat, ftex, fm, ceramic, stickMat);
    root.add(g);
    return { g, ceramic, stickMat, discMat, fm };
  });
  return {
    update(t: number) {
      let any = false;
      items.forEach((it, i) => {
        const s = saucerState(t, i, timing), on = s.alpha > 0.001, r = places[i].r;
        it.g.visible = on; any ||= on;
        if (!on) return;
        it.g.position.z = tableZ + s.lift * r;
        it.g.scale.setScalar(r * (0.85 + 0.15 * s.k));
        it.ceramic.opacity = s.alpha; it.stickMat.opacity = s.alpha; it.discMat.opacity = s.alpha; it.fm.opacity = s.alpha;
      });
      root.visible = any;
    },
    dispose() { group.remove(root); disposables.forEach((o) => o.dispose()); },
  };
}
