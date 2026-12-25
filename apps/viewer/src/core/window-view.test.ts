import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TASTE_ROOM, cameraOf, irisRadius, rimProfile, rimShape, roomLook, roomShows, sunTint, tableFrame, tableFree, wallExtras, windowGeom } from './taste-scene';
import { WINDOW_VIEW, WINDOW_VIEW_GLSL, bakeWindowView, sunsetSky, viewGround, windowViewLook, windowViewUv } from './window-view';

const V = windowViewLook(undefined), RAD = Math.PI / 180;
/** A flat plain at 350 m with one ridge 5 km south of the eye, 400 m over it, running east to west. */
const ridge = (_lng: number, lat: number) => 350 + 400 * Math.exp(-((((lat - V.eye[1]) * 110_574 + 5000) / 900) ** 2));
const px = (p: { w: number; data: Uint8Array }, x: number, y: number) => [...p.data.subarray((y * p.w + x) * 4, (y * p.w + x) * 4 + 3)];

describe('The landscape behind the window', () => {
  it('the look: defaults inside their ranges, a step can move the eye and the axis, a broken value falls back', () => {
    expect(V).toEqual(WINDOW_VIEW);
    expect(windowViewLook({ look: 170, eye: [23.6, 46.75], tilt: 99, cell: 'x' })).toMatchObject({ look: 170, eye: [23.6, 46.75], tilt: 40, cell: WINDOW_VIEW.cell });
    expect(windowViewLook({ eye: [1] }).eye).toEqual(WINDOW_VIEW.eye); expect(windowViewLook({ enabled: false }).enabled).toBe(false);
  });

  it('with no terrain: the drawn sky alone, warm at the horizon by the sun, cooler high up and away from it; no relief is guessed', () => {
    const p = bakeWindowView(null, V, 128, 64);
    expect(p.relief).toBe(false); expect([...p.ridge].every((e) => e === V.low)).toBe(true);
    expect(p.data.length).toBe(128 * 64 * 4); expect(p.data[3]).toBe(255);
    const sunCol = Math.round(((V.sunAzimuth - V.look) / V.span + 0.5) * 128), horizonRow = Math.round(((0 - V.low) / (V.high - V.low)) * 64);
    const [r, , b] = px(p, sunCol - 6, horizonRow + 2), [r2, , b2] = px(p, 4, 62);
    expect(r).toBeGreaterThan(b + 60); expect(r - b).toBeGreaterThan(r2 - b2);                   // orange by the sun, mauve far and high
    const warm = (c: number[]) => c[0] / c[2];
    expect(warm(sunsetSky(V, V.sunAzimuth - 5, 0))).toBeGreaterThan(warm(sunsetSky(V, V.sunAzimuth - 100, 0))); expect(warm(sunsetSky(V, V.sunAzimuth - 100, 0))).toBeGreaterThan(warm(sunsetSky(V, V.sunAzimuth - 100, 20)));
    expect(bakeWindowView(() => NaN, V, 32, 16).relief).toBe(false);                           // tiles that give nothing
  });

  it('with terrain: a ridge 5 km south stands over the horizon where the view meets it, as high as its exaggerated height, and the plain in front lies under the horizon', () => {
    const v = windowViewLook({ look: 180, span: 60 }), p = bakeWindowView(ridge, v, 240, 192), mid = 120;
    expect(p.relief).toBe(true);
    // the eye is eyeHeight over the plain; the ridge's crest 400 m x exaggeration over it, about 5 km away
    const want = Math.atan2(400 * v.exaggeration - v.eyeHeight, 5000) / RAD;
    expect(p.ridge[mid]).toBeGreaterThan(want - 1.2); expect(p.ridge[mid]).toBeLessThan(want + 0.6);
    // looking 30 degrees off the ridge's normal it is farther: lower on the horizon
    expect(p.ridge[2]).toBeLessThan(p.ridge[mid]);
    // under the crest the column is land (not the sky's color), over it the sky; the near plain is darker than the far ridge's haze
    const rowOf = (el: number) => Math.round(((el - v.low) / (v.high - v.low)) * 192), sky = bakeWindowView(null, v, 240, 192);
    expect(px(p, mid, rowOf(want + 3))).toEqual(px(sky, mid, rowOf(want + 3)));
    expect(px(p, mid, rowOf(want - 3))).not.toEqual(px(sky, mid, rowOf(want - 3)));
    expect(px(p, mid, 0)).not.toEqual(px(sky, mid, 0));                                         // the ground reaches the panorama's foot
    const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    expect(lum(px(p, mid, rowOf(-10)))).toBeLessThan(lum(px(p, mid, rowOf(want - 1.5))));     // aerial perspective: farther = lighter
    // the same tiles, the same picture
    expect(bakeWindowView(ridge, v, 240, 192).data).toEqual(p.data);
  });

  it('the low-poly ground: a square grid around the eye, heights exaggerated over the eye\'s own ground, a hole lies flat', () => {
    const g = viewGround(ridge, V)!;
    expect(g.n % 2).toBe(1); expect(g.z.length).toBe(g.n * g.n); expect(g.eyeZ).toBeCloseTo(350 + V.eyeHeight, 1);
    let hi = 0; for (const z of g.z) hi = Math.max(hi, z);
    expect(hi).toBeGreaterThan(350 + 380 * V.exaggeration); expect(hi).toBeLessThanOrEqual(350 + 400 * V.exaggeration + 1e-3);
    const holes = viewGround((lng, lat) => (lng > V.eye[0] + 0.05 ? NaN : ridge(lng, lat)), V)!;
    expect(holes.z[Math.floor(g.n / 2) * g.n + g.n - 1]).toBe(350);
  });

  it('the lookup: the ray straight through the wall, tipped by the tilt, lands in the middle column; right is right, up is up; the shader has the same numbers', () => {
    const f: [number, number] = [Math.sin(-15 * RAD), Math.cos(-15 * RAD)], right: [number, number] = [f[1], -f[0]];
    const ray = (az: number, el: number): [number, number, number] => { const c = Math.cos(el * RAD), a = az * RAD; return [c * (f[0] * Math.cos(a) + right[0] * Math.sin(a)), c * (f[1] * Math.cos(a) + right[1] * Math.sin(a)), Math.sin(el * RAD)]; };
    const [u0, v0] = windowViewUv(ray(0, -V.tilt), f, V);
    expect(u0).toBeCloseTo(0.5, 6); expect(v0).toBeCloseTo((0 - V.low) / (V.high - V.low), 6);   // the camera looking down by the tilt sees the horizon
    expect(windowViewUv(ray(20, -V.tilt), f, V)[0]).toBeGreaterThan(0.5); expect(windowViewUv(ray(0, -V.tilt + 5), f, V)[1]).toBeCloseTo((5 - V.low) / (V.high - V.low), 6);
    expect(windowViewUv(ray(0, -80), f, V)[1]).toBe(0); expect(windowViewUv(ray(89, 0), f, V)[0]).toBe(1);
    expect(WINDOW_VIEW_GLSL).toContain('fw * c - d.z * s'); expect(WINDOW_VIEW_GLSL).toContain('uPanoOn');
  });
});

describe('The room around the plate: the table, the rim, the closing in', () => {
  const STEP = { plateR: 3900, wallAt: 3, wallBearing: -15, keyAzimuth: 335, keyElevation: 22 }, room = roomLook(undefined);

  it('the look: defaults, ranges, the view passed through', () => {
    expect(room).toEqual({ ...TASTE_ROOM, view: {} }); expect(room.windowSeen).toBe(false); expect(room.cloth.enabled).toBe(true);
    expect(roomLook({ tableHalf: 99, roomAt: 0.1, view: { look: 170 } })).toMatchObject({ tableHalf: 30, roomAt: 0.5, view: { look: 170 } });
  });

  it('only the disc is left of the map: the open map closes from 8 radii to the disc\'s own, and the room shows only after the table has passed the wall\'s foot', () => {
    expect(irisRadius(3900, 0)).toBe(8 * 3900); expect(irisRadius(3900, 1)).toBe(3900);
    for (let k = 0; k < 1; k += 0.05) expect(irisRadius(3900, k + 0.05)).toBeLessThan(irisRadius(3900, k));
    expect(roomShows(room, 0)).toBe(0); expect(roomShows(room, room.roomAt)).toBe(0); expect(roomShows(room, 1)).toBe(1);
    // whenever any of the room shows, the open map ends before the farthest wall a step can ask for (4 radii) and before the default table's front edge
    for (let k = 0; k <= 1; k += 0.01) if (roomShows(room, k) > 0) { expect(irisRadius(1, k)).toBeLessThan(3); expect(irisRadius(1, k)).toBeLessThan(room.tableFront); }
    expect(sunTint([1.07, 1, 0.88], 0)).toEqual([1.07, 1, 0.88]); expect(sunTint([1.07, 1, 0.88], 1)[0]).toBeGreaterThan(sunTint([1.07, 1, 0.88], 1)[2] * 2);
  });

  it('the table\'s frame: plate radii, the plate at its origin, the wall behind; the free area is the table less the plate', () => {
    // (the room whose window is seen: a table with edges and the wall behind it)
    const seen = roomLook({ windowSeen: true }), t = tableFrame(STEP, seen);
    expect(t.R).toBe(3900); expect(t.f[0] * t.u[0] + t.f[1] * t.u[1]).toBeCloseTo(0, 9); expect(t.u[0]).toBeGreaterThan(0.9);   // right of the camera at bearing -15
    expect(t.back).toBeLessThan(STEP.wallAt); expect(t.plate).toBe(room.rimOut);
    // the window not seen (the default): no edge anywhere a camera of the clip looks, the unseen wall behind
    const open = tableFrame(STEP, room); expect(open.halfW).toBeGreaterThan(30); expect(open.front).toBeGreaterThan(30); expect(open.back).toBeLessThan(room.light.wallAt); expect(tableFree(open, 9, -9, 1)).toBe(true);
    expect(tableFree(t, 0, 0, 0.2)).toBe(false); expect(tableFree(t, 1.45, 0, 0.2)).toBe(false);          // on the plate, on its rim
    expect(tableFree(t, 2.2, -0.6, 0.45)).toBe(true); expect(tableFree(t, -2.4, 1.2, 0.45)).toBe(true);   // beside the plate
    expect(tableFree(t, 0, 2.8, 0.3)).toBe(false); expect(tableFree(t, 0, -3.0, 0.3)).toBe(false); expect(tableFree(t, 5.5, 0, 0.3)).toBe(false);   // in the wall, over the front edge, over the side
  });

  it('the plate: a well around the disc, a broad rim up to a thick rounded edge, the underside back down to the foot ring; never inside the disc', () => {
    const { pts: p, top, foot } = rimShape(room);
    expect(rimProfile(room)).toEqual(p); expect(p[0]).toEqual([1, 0]);
    // the upper side goes outward and never down; its top is the lip; the well's wall is the steep part, the broad rim nearly flat
    for (let i = 1; i < top; i++) { expect(p[i][0]).toBeGreaterThan(p[i - 1][0]); expect(p[i][1]).toBeGreaterThanOrEqual(p[i - 1][1]); }
    expect(Math.max(...p.map((q) => q[1]))).toBeCloseTo(room.rimLip, 9); expect(Math.max(...p.map((q) => q[0]))).toBeCloseTo(room.rimOut, 9);
    const slope = (i: number) => (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0]);
    expect(slope(4)).toBeGreaterThan(3 * slope(top - 2));
    // under the edge: back in, down to the table at the foot ring, which is outside the disc and well inside the edge
    for (let i = top + 7; i < p.length; i++) { expect(p[i][0]).toBeLessThan(p[i - 1][0]); expect(p[i][1]).toBeLessThanOrEqual(p[i - 1][1]); }
    expect(p[p.length - 1][0]).toBeCloseTo(foot, 9); expect(p[p.length - 1][1]).toBeCloseTo(0, 9); expect(foot).toBeGreaterThan(1); expect(foot).toBeLessThan(room.rimOut - 0.15);
    for (const q of p) { expect(q[0]).toBeGreaterThanOrEqual(1); expect(q[1]).toBeGreaterThanOrEqual(0); }
  });

  it('the wall fills the frame: plaster from the window wall\'s top to the room\'s height and down to the floor', () => {
    const g = windowGeom(STEP), ex = wallExtras(g, STEP.plateR, room);
    expect(ex).toHaveLength(2); expect(ex.every((b) => b.kind === 0)).toBe(true);
    expect(ex[0].z0).toBe(g.height); expect(ex[0].z1).toBe(room.wallHeight * STEP.plateR); expect(ex[1].z0).toBe(-room.floorDrop * STEP.plateR); expect(ex[1].z1).toBe(0);
    // the sunset's window at 3 radii: wider than the plate, its sill just over the table, its top under 4 radii
    expect(g.right - g.left).toBeGreaterThan(2 * 1.17 * STEP.plateR); expect(g.sill).toBeLessThan(0.2 * STEP.plateR); expect(g.top).toBeLessThan(4 * STEP.plateR);
  });

  it('the camera\'s place from a world-to-clip matrix', () => {
    // a perspective camera at (3, -4, 5) looking at the origin: projection x view, column-major
    const eye = [3, -4, 5], fwd = eye.map((c) => -c / Math.hypot(...eye)), rt = [fwd[1] * 1 - fwd[2] * 0, fwd[2] * 0 - fwd[0] * 1, 0].map((c, _, a) => c / Math.hypot(...a));
    const upv = [rt[1] * fwd[2] - rt[2] * fwd[1], rt[2] * fwd[0] - rt[0] * fwd[2], rt[0] * fwd[1] - rt[1] * fwd[0]];
    const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const view = [[...rt, -dot(rt, eye)], [...upv, -dot(upv, eye)], [...fwd.map((c) => -c), dot(fwd, eye)], [0, 0, 0, 1]];
    const n = 0.1, fz = 100, t = 1 / Math.tan(0.3), proj = [[t / 1.6, 0, 0, 0], [0, t, 0, 0], [0, 0, (fz + n) / (n - fz), (2 * fz * n) / (n - fz)], [0, 0, -1, 0]];
    const m: number[] = [];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m.push(proj[r][0] * view[0][c] + proj[r][1] * view[1][c] + proj[r][2] * view[2][c] + proj[r][3] * view[3][c]);
    const cam = cameraOf(m)!;
    expect(cam[0]).toBeCloseTo(3, 6); expect(cam[1]).toBeCloseTo(-4, 6); expect(cam[2]).toBeCloseTo(5, 6);
    expect(cameraOf([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])).toBeNull();
  });

  it('no shader of the layer uses a word GLSL ES keeps for itself as a name (the whole shader would be refused, nothing drawn)', () => {
    const src = readFileSync(new URL('../three/taste-relief-layer.ts', import.meta.url), 'utf8') + readFileSync(new URL('./taste-scene.ts', import.meta.url), 'utf8') + readFileSync(new URL('./window-view.ts', import.meta.url), 'utf8');
    const glsl = [...src.matchAll(/\/\* glsl \*\/ `([\s\S]*?)`;/g)].map((m) => m[1].replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
    expect(glsl.length).toBeGreaterThan(5000);
    for (const word of ['cast', 'sample', 'filter', 'input', 'output', 'half', 'fixed', 'active', 'common', 'partition', 'patch', 'resource', 'inline', 'public', 'static', 'extern', 'external', 'interface', 'long', 'short', 'double', 'unsigned', 'superp', 'namespace', 'using', 'class', 'union', 'enum', 'typedef', 'template', 'this', 'goto', 'sizeof', 'smooth', 'flat', 'layout', 'centroid', 'invariant', 'switch', 'default', 'case', 'texture'])
      expect(glsl, word).not.toMatch(new RegExp(`\\b(float|vec2|vec3|vec4|int|bool|mat3|mat4)\\s+(\\w+\\s*(=[^;,]*)?,\\s*)*${word}\\b`));
  });

  it('the room\'s shaders: the table is opaque around the disc out to its edges, the floor is never drawn over the open map, the window is the baked landscape', () => {
    const src = readFileSync(new URL('../three/taste-relief-layer.ts', import.meta.url), 'utf8');
    const part = (name: string) => { const a = src.indexOf(`const ${name} = /* glsl */ \``); expect(a, name).toBeGreaterThan(-1); return src.slice(a, src.indexOf('`;', a)); };
    // with no edge (the window not seen: uOpen) the table is opaque everywhere around the disc; with edges, out to them
    expect(part('PLATE')).toContain('smoothstep(R - aa, R + aa, r) * mix(1.0, onTable, uRoom * (1.0 - uOpen))');
    // round 7's brown disc: the wall's foot under the table was seen through the open map; it is cut there like the floor
    expect(part('ROOM_FRAG')).toContain('if (length(q0) < uDisc.z) discard;');
    // the wall, the table's sides and the floor are drawn only in a room whose window is seen
    expect(src).toContain('this.wall.visible = this.look.wall && on && seen'); expect(src).toContain('this.under.visible = on && seen');
    expect(part('UNDER_FRAG')).toContain('if (length(q0) < uDisc.z) discard;');
    expect(part('ROOM_FRAG')).toContain('windowView(normalize(vW - uCam))');
    for (const scene of ['RIM_FRAG', 'UNDER_FRAG']) expect(part(scene), scene).not.toContain('uRamp');
    for (const leaf of ['FRAG', 'VERT', 'GRAIN_FRAG']) for (const word of ['uPano', 'uSun', 'uRoom', 'windowView']) expect(part(leaf), `${leaf} has ${word}`).not.toContain(word);
  });
});
