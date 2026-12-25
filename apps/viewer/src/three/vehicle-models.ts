// The vehicle's meshes (vehicle-layer.ts), built from primitives, no model file: the car with its headlight beams and
// tail lights, the small plane with its navigation lights, the trails as ribbons and the compass rose under the car.
import * as THREE from 'three';
import { ribbon, type Vehicle } from '../core/drive';
import { BLOOM_LAYER } from './bloom-layer';
import type { VehicleLook } from './vehicle-layer';

/** The default body colour of vehicle-layer's LOOK: a theme that sets its own keeps it on every car. */
const LOOK_BODY = '#e8f1f2';

const TRAIL_VERT = /* glsl */ `attribute float aAlpha; varying float vAlpha; void main() { vAlpha = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TRAIL_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uOpacity; varying float vAlpha; void main() { float a = vAlpha * vAlpha * uOpacity; gl_FragColor = vec4(uColor * a, a); }`;
/** A fading ribbon (premultiplied, additive-ish over the map): the plane's contrail, the car's tail-light streaks. */
export function trailMesh(color: string, opacity: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({ vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG, uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  m.frustumCulled = false;
  m.layers.enable(BLOOM_LAYER);
  return m;
}
export function setRibbon(mesh: THREE.Mesh, points: Vehicle[], width: number, lift: number, offset: (v: Vehicle) => Vehicle = (v) => v) {
  const r = ribbon(points.map(offset), width, lift);
  const g = mesh.geometry;
  g.setAttribute('position', new THREE.BufferAttribute(r.positions, 3));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(r.alphas, 1));
  g.attributes.position.needsUpdate = true;
  mesh.visible = r.positions.length > 0;
}

/** A soft pool of light: a square texture bright at one end, fading to nothing. */
function beamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 128);
  // Narrower at the lamp, wider ahead.
  g.globalCompositeOperation = 'destination-in';
  g.beginPath(); g.moveTo(20, 128); g.lineTo(44, 128); g.lineTo(64, 0); g.lineTo(0, 0); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildCar(look: VehicleLook): { group: THREE.Group; wheels: THREE.Mesh[]; lights: THREE.Material[] } {
  const g = new THREE.Group();
  // F23: the local car. A Dacia 1300 in Romania (three boxes: the long bonnet, a narrow upright cabin, the boot a step
  // lower; an ivory body, a dark grille band); a New York taxi (the yellow sedan with its roof sign). Own shapes from
  // boxes, no model file; the generic white car elsewhere. A theme's own body colour (fx.vehicle.body) still wins.
  const car = look.car ?? 'generic';
  const own = look.body !== LOOK_BODY;
  const bodyColour = own || car === 'generic' ? look.body : car === 'dacia-1300' ? '#ece4cf' : '#f6b800';
  const body = new THREE.MeshLambertMaterial({ color: new THREE.Color(bodyColour) });
  const glass = new THREE.MeshLambertMaterial({ color: new THREE.Color(look.glass) });
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color('#15191c') });
  // The car faces +y (north) before its heading turns it.
  if (car === 'dacia-1300') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.65, 4.35, 0.62), body); lower.position.z = 0.72; g.add(lower);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.46, 1.75, 0.6), glass); cabin.position.set(0, -0.2, 1.33); g.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.55, 0.06), body); roof.position.set(0, -0.22, 1.66); g.add(roof);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.2), dark); grille.position.set(0, 2.18, 0.82); g.add(grille);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.1), dark); bumper.position.set(0, 2.2, 0.5); g.add(bumper);
    const rear = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.1), dark); rear.position.set(0, -2.2, 0.5); g.add(rear);
  } else {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.4, 0.7), body); lower.position.z = 0.75; g.add(lower);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.62), glass); cabin.position.set(0, -0.3, 1.41); g.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 0.06), body); roof.position.set(0, -0.35, 1.75); g.add(roof);
    if (car === 'taxi-ny') {
      // The roof sign, lit at night like the lamps; a black band along the side.
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.26), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3b8') }));
      sign.position.set(0, -0.3, 1.91); g.add(sign);
      for (const x of [-0.905, 0.905]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.02, 3.6, 0.1), dark); band.position.set(x, 0, 0.78); g.add(band); }
    }
  }
  const wheels: THREE.Mesh[] = [];
  const wheelGeom = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
  for (const [x, y] of [[-0.85, 1.4], [0.85, 1.4], [-0.85, -1.4], [0.85, -1.4]]) {
    const w = new THREE.Mesh(wheelGeom, dark);
    w.rotation.z = Math.PI / 2; // the cylinder's axis across the car
    w.position.set(x, y, 0.33);
    g.add(w); wheels.push(w);
  }
  // Lamps: small bright blocks, and the beams on the road.
  const warm = new THREE.Color(look.warm);
  const head = new THREE.MeshBasicMaterial({ color: warm });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.tail) });
  for (const x of [-0.6, 0.6]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.2), head); h.position.set(x, 2.21, 0.8); g.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.16), tail); t.position.set(x, -2.21, 0.85); g.add(t);
  }
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), color: warm, transparent: true, opacity: look.beamOpacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(look.beamWidth, look.beamLength), beamMat);
  beam.position.set(0, 2.2 + look.beamLength / 2, 0.06);
  g.add(beam);
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.tail), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.2), glowMat); glow.position.set(0, -3.2, 0.05); g.add(glow);
  // A soft shadow under the car grounds it.
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.position.z = 0.03; g.add(shadow);
  g.traverse((o) => { const m = o as THREE.Mesh; if (([beamMat, glowMat, head, tail] as THREE.Material[]).includes(m.material as THREE.Material)) m.layers.enable(BLOOM_LAYER); });
  return { group: g, wheels, lights: [beamMat, glowMat, head, tail] };
}

export function buildPlane(look: VehicleLook): { group: THREE.Group; strobe: THREE.Material; lights: THREE.Material[] } {
  const g = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color: new THREE.Color(look.body) });
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color(look.glass) });
  const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 8, 6, 12), body); fuselage.position.z = 1.6; g.add(fuselage); // along y
  const wing = new THREE.Mesh(new THREE.BoxGeometry(12, 1.8, 0.16), body); wing.position.set(0, 0.4, 1.3); g.add(wing);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 0.12), body); stab.position.set(0, -4.4, 1.7); g.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 1.9), body); fin.position.set(0, -4.3, 2.6); g.add(fin);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.5), dark); canopy.position.set(0, 1.6, 2.4); g.add(canopy);
  const left = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3b30') });
  const right = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2fe36b') });
  const white = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff') });
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), left); l.position.set(-6, 0.4, 1.3); g.add(l);
  const r = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), right); r.position.set(6, 0.4, 1.3); g.add(r);
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), white); s.position.set(0, -4.3, 3.6); g.add(s);
  g.traverse((o) => { const m = o as THREE.Mesh; if (([white, left, right] as THREE.Material[]).includes(m.material as THREE.Material)) m.layers.enable(BLOOM_LAYER); });
  return { group: g, strobe: white, lights: [left, right] };
}

/** A small compass rose for the ground under the car: ring, ticks every 45 degrees, N E S W; north up (+y). */
export function roseTexture(size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const g = c.getContext('2d')!;
  const r = size / 2, cx = r, cy = r;
  g.strokeStyle = '#ffffff'; g.fillStyle = '#ffffff'; g.lineWidth = size * 0.012;
  g.beginPath(); g.arc(cx, cy, r * 0.86, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, len = i % 2 ? 0.06 : 0.11;
    g.beginPath(); g.moveTo(cx + Math.sin(a) * r * 0.86, cy - Math.cos(a) * r * 0.86); g.lineTo(cx + Math.sin(a) * r * (0.86 - len), cy - Math.cos(a) * r * (0.86 - len)); g.stroke();
  }
  g.font = `bold ${Math.round(size * 0.16)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const letters: [string, number, number][] = [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]];
  for (const [l, dx, dy] of letters) g.fillText(l, cx + dx * r * 0.6, cy + dy * r * 0.6);
  // The north needle, filled.
  g.beginPath(); g.moveTo(cx, cy - r * 0.45); g.lineTo(cx - r * 0.06, cy - r * 0.2); g.lineTo(cx + r * 0.06, cy - r * 0.2); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
