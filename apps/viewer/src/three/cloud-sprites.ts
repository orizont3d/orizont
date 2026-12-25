// The cloud sprites as Three geometry: flat soft quads at cloud height (seen from above and obliquely, as a map is)
// and their shadow quads on the ground, from one procedural texture (no asset to license). Shared by the map's
// cloud layer and the diorama. The texture is drawn once: a dozen soft blobs in a circle, grey levels = alpha.
import * as THREE from 'three';
import { hash, type Cloud } from '../core/clouds';

export function cloudTexture(size = 256, seed = 11): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, size, size);
  for (let k = 0; k < 14; k++) {
    const a = hash(seed, k, 1) * Math.PI * 2, r = hash(seed, k, 2) * size * 0.26;
    const x = size / 2 + Math.cos(a) * r, y = size / 2 + Math.sin(a) * r * 0.7;
    const rad = size * (0.1 + 0.14 * hash(seed, k, 3));
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)'); grad.addColorStop(0.6, 'rgba(255,255,255,0.22)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, size, size);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface CloudQuads { group: THREE.Group; set: (clouds: Cloud[], shadow: [number, number] | null, up: 'y' | 'z', ground: number, shadowStrength: number, drawClouds?: boolean) => void; setColor: (c: string) => void; dispose: () => void }

/** Up to `max` cloud quads and as many shadow quads, placed by `set` (local metres). On the map z is up; in the
 *  diorama y is up and `ground` is the scene height the shadows lie on. */
/** "Only the globe" (core/disc-clip.ts) for the shadow quads: a fragment farther than uDiscR from uDiscC (the layer's
 *  local metres, the ground plane) is dropped; uDiscR 0 = no disc. */
export type QuadsClip = { uDiscC: { value: THREE.Vector2 }; uDiscR: { value: number } };
function clipped(mat: THREE.Material, clip: QuadsClip) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, clip);
    shader.vertexShader = 'varying vec2 vGroundXY;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vGroundXY = (modelMatrix * vec4(transformed, 1.0)).xy;');
    shader.fragmentShader = 'uniform vec2 uDiscC; uniform float uDiscR; varying vec2 vGroundXY;\n' + shader.fragmentShader.replace('void main() {', 'void main() {\n  if (uDiscR > 0.0 && length(vGroundXY - uDiscC) > uDiscR) discard;');
  };
  mat.customProgramCacheKey = () => 'od-cloud-shadow-disc';
  return mat;
}

export function cloudQuads(texture: THREE.Texture, color: string, max = 80, clip?: QuadsClip): CloudQuads {
  const group = new THREE.Group();
  const geom = new THREE.PlaneGeometry(1, 1);
  const cloudMat = new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color(color), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 1 });
  const shadowMat = new THREE.MeshBasicMaterial({ map: texture, color: 0x000000, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 1 });
  const clouds: THREE.Mesh[] = [], shadows: THREE.Mesh[] = [];
  for (let i = 0; i < max; i++) {
    const m = new THREE.Mesh(geom, cloudMat.clone()); m.frustumCulled = false; m.visible = false; m.renderOrder = 20; group.add(m); clouds.push(m);
    const sm = shadowMat.clone(); if (clip) clipped(sm, clip);
    const s = new THREE.Mesh(geom, sm); s.frustumCulled = false; s.visible = false; s.renderOrder = 5; group.add(s); shadows.push(s);
  }
  return {
    group,
    set(list, shadow, up, ground, shadowStrength, drawClouds = true) {
      for (let i = 0; i < max; i++) {
        const c = list[i], m = clouds[i], s = shadows[i];
        if (!c) { m.visible = s.visible = false; continue; }
        m.visible = drawClouds;
        (m.material as THREE.MeshBasicMaterial).opacity = c.opacity;
        m.scale.set(c.size, c.size * 0.7, 1);
        if (up === 'z') { m.position.set(c.x, c.y, c.alt); m.rotation.set(0, 0, c.rotation); }
        else { m.position.set(c.x, c.alt, -c.y); m.rotation.set(-Math.PI / 2, 0, c.rotation); }
        s.visible = !!shadow && shadowStrength > 0;
        if (shadow) {
          (s.material as THREE.MeshBasicMaterial).opacity = c.opacity * shadowStrength;
          s.scale.copy(m.scale);
          if (up === 'z') { s.position.set(c.x + shadow[0], c.y + shadow[1], ground + 1.5); s.rotation.set(0, 0, c.rotation); }
          else { s.position.set(c.x + shadow[0], ground + 1.5, -(c.y + shadow[1])); s.rotation.set(-Math.PI / 2, 0, c.rotation); }
        }
      }
    },
    setColor: (c) => { for (const m of clouds) (m.material as THREE.MeshBasicMaterial).color.set(c); },
    dispose: () => { geom.dispose(); for (const m of [...clouds, ...shadows]) (m.material as THREE.Material).dispose(); texture.dispose(); },
  };
}
