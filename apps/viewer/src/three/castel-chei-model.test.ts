import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CASTEL_PARTS, CASTEL_SOURCE } from './castel-chei-data';
import { CASTEL_ASSUMED, CASTEL_COLORS, setBackWings, bodyWings, buildCastel, castelCentre, groundUnder, ringArea, ringOrientation, ringToLocal, towerRing, type XY } from './castel-chei-model';

const body = CASTEL_PARTS.find((p) => p.role === 'body')!;

describe('the castle footprint (OpenStreetMap)', () => {
  it('has the named body, four towers, the outbuilding and two pavilions, with no heights in the source', () => {
    expect(body.name).toBe('Castelul Templul Cavalerilor');
    expect(CASTEL_PARTS.filter((p) => p.role === 'tower')).toHaveLength(4);
    expect(CASTEL_PARTS.filter((p) => p.role === 'outbuilding')).toHaveLength(1);
    expect(CASTEL_PARTS.filter((p) => p.role === 'pavilion')).toHaveLength(2);
    for (const p of CASTEL_PARTS) { expect(p.height).toBeNull(); expect(p.levels).toBeNull(); expect(p.ring.length).toBeGreaterThan(3); }
    expect(CASTEL_SOURCE.license).toBe('ODbL 1.0');
  });
  it('sits by Drumul Castelului, within 250 m of the bend photo point', () => {
    const [lng, lat] = castelCentre();
    const d = Math.hypot((lng - 23.58264) * 111320 * Math.cos((lat * Math.PI) / 180), (lat - 46.37791) * 110540);
    expect(lng).toBeCloseTo(23.5812, 3);
    expect(lat).toBeCloseTo(46.3765, 3);
    expect(d).toBeGreaterThan(100);
    expect(d).toBeLessThan(250);
  });
});

describe('placement math', () => {
  const local = ringToLocal(body.ring, castelCentre());
  it('turns the ring into counter-clockwise metres around the centre', () => {
    expect(local.length).toBe(body.ring.length - 1);
    const area = ringArea(local);
    expect(area).toBeGreaterThan(600);
    expect(area).toBeLessThan(750);
    const xs = local.map((p) => p[0]), ys = local.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(28);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(33);
    expect(Math.min(...ys) + Math.max(...ys)).toBeCloseTo(0, 6);
  });
  it('reads the orientation from the longest wall (a few degrees off north)', () => {
    const a = ringOrientation(local);
    expect(Math.abs(a)).toBeLessThan(10);
    const square: XY[] = [[0, 0], [10, 0], [10, 4], [0, 4]];
    expect(ringOrientation(square)).toBeCloseTo(0, 6);
    const turned = square.map(([x, y]) => [x * Math.cos(0.3) - y * Math.sin(0.3), x * Math.sin(0.3) + y * Math.cos(0.3)] as XY);
    expect(ringOrientation(turned)).toBeCloseTo((0.3 * 180) / Math.PI, 5);
  });
  it('finds the court open to the north and three wings', () => {
    const w = bodyWings(local);
    expect(w.court).not.toBeNull();
    expect(w.wings).toHaveLength(3);
    expect(w.court!.v1).toBeCloseTo(w.box.v1, 6);
    expect(w.court!.u1 - w.court!.u0).toBeGreaterThan(7);
    expect(w.court!.u1 - w.court!.u0).toBeLessThan(11);
    expect(bodyWings([[0, 0], [10, 0], [10, 4], [0, 4]]).wings).toHaveLength(1);
  });
  it('keeps a tower\'s centre and area in its 12-sided ring', () => {
    const t = ringToLocal(CASTEL_PARTS.find((p) => p.role === 'tower')!.ring, castelCentre());
    const r = towerRing(t);
    expect(r).toHaveLength(12);
    expect(Math.abs(ringArea(r))).toBeCloseTo(Math.abs(ringArea(t)), 3);
  });
  it('stands on the lowest ground under it, and waits for the terrain', () => {
    const pts: XY[] = [[0, 0], [1, 0], [1, 1]];
    expect(groundUnder(pts, ([x, y]) => 500 + x + 2 * y)).toBe(500);
    expect(groundUnder(pts, ([x]) => (x ? null : 500))).toBeNull();
    expect(groundUnder(pts, () => undefined)).toBeNull();
  });
});

describe('the model', () => {
  const { group, triangles } = buildCastel();
  it('is low-poly, in metres, on the ground, the same on every build', () => {
    expect(triangles).toBeGreaterThan(200);
    expect(triangles).toBeLessThan(3000);
    const box = new THREE.Box3().setFromObject(group);
    expect(box.min.z).toBeCloseTo(-CASTEL_ASSUMED.plinth, 6);
    expect(box.max.z).toBeCloseTo(CASTEL_ASSUMED.towerEave + CASTEL_ASSUMED.towerCone, 6);
    expect(box.max.x - box.min.x).toBeLessThan(60);
    const again = buildCastel().group.getObjectByName('walls') as THREE.Mesh;
    const first = group.getObjectByName('walls') as THREE.Mesh;
    expect(Array.from(again.geometry.getAttribute('position').array)).toEqual(Array.from(first.geometry.getAttribute('position').array));
  });
  it('has the photo cues: the roof ridge at 17 to 19 m, the tower tips at 20 to 22 m, the upper floor set back', () => {
    const roofs = group.getObjectByName('roofs') as THREE.Mesh, z = roofs.geometry.getAttribute('position');
    const body = CASTEL_PARTS.find((p) => p.role === 'body')!;
    const w = bodyWings(ringToLocal(body.ring, castelCentre())), up = setBackWings(w, CASTEL_ASSUMED.setBack);
    expect(up).toHaveLength(3);
    expect(up[0].v0).toBeCloseTo(w.box.v0 + CASTEL_ASSUMED.setBack, 6);
    const ridge = CASTEL_ASSUMED.upperEave + (Math.min(up[0].u1 - up[0].u0, up[0].v1 - up[0].v0) / 2) * Math.tan((CASTEL_ASSUMED.upperPitchDeg * Math.PI) / 180);
    expect(ridge).toBeGreaterThan(17); expect(ridge).toBeLessThan(19);
    const tip = CASTEL_ASSUMED.towerEave + CASTEL_ASSUMED.towerCone;
    expect(tip).toBeGreaterThanOrEqual(20); expect(tip).toBeLessThanOrEqual(22);
    let top = -Infinity; for (let i = 0; i < z.count; i++) top = Math.max(top, z.getZ(i));
    expect(top).toBeCloseTo(tip, 5);
    expect(CASTEL_COLORS.roof).toBe('#a8471f');
    expect(group.userData.heights_source).toBe('estimated from a photo');
  });
  it('says what is assumed', () => {
    expect(group.userData.heights_known).toBe(false);
    expect(group.userData.footprint.credit).toContain('OpenStreetMap contributors');
    expect(group.userData.footprint.ways).toContain(1146997455);
  });
});
