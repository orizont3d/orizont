// The style kit's GL side without a GPU: the shell's buffers, the uniforms from the look, the studs' instances.
import { describe, expect, it } from 'vitest';
import { applyStyle, buildShell, shellGeometry, studGeometry, studMesh, studPlaces, styleMaterial, styleUniforms, tickStyle, STYLE_FRAG, STYLE_VERT, STUD_FRAG, type StyleBuilding } from './building-style';
import { BUILDING_STYLE, buildingStyleDefaults } from '../core/building-style';
import type { Ring } from './walls';

const square = (s: number, x = 0, y = 0): Ring => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const b = (over: Partial<StyleBuilding> = {}): StyleBuilding => ({ ring: square(16), height: 12, known: true, seed: 0.3, ground: 0, ...over });

describe('the shell', () => {
  it('is the walls alone unless the style colors the roofs', () => {
    const s = buildShell([b()], false);
    expect(s.wallCount).toBe(24); expect(s.count).toBe(24);
    expect(s.positions.length).toBe(72); expect(s.uvs.length).toBe(48); expect(s.normals.length).toBe(72); expect(s.edges.length).toBe(96);
  });
  it('adds the flat roof, a hair over the map\'s own, facing up, at the building\'s height', () => {
    const s = buildShell([b({ ground: 340 })], true);
    expect(s.count - s.wallCount).toBe(6);
    for (let i = s.wallCount; i < s.count; i++) { expect(s.positions[i * 3 + 2]).toBeCloseTo(352.05); expect(s.normals[i * 3 + 2]).toBe(1); expect(s.tops[i]).toBe(12); expect(s.edges[i * 4 + 2]).toBe(-1); }
    for (let i = 0; i < s.wallCount; i++) expect(s.normals[i * 3 + 2]).toBe(0);
  });
  it('cuts the courtyards out of the roof', () => {
    const area = (s: ReturnType<typeof buildShell>) => { let a = 0; for (let i = s.wallCount; i < s.count; i += 3) { const p = (k: number) => [s.positions[(i + k) * 3], s.positions[(i + k) * 3 + 1]]; const [x0, y0] = p(0), [x1, y1] = p(1), [x2, y2] = p(2); a += Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) / 2; } return a; };
    expect(area(buildShell([b()], true))).toBeCloseTo(256);
    expect(area(buildShell([b({ holes: [square(8, 4, 4).reverse() as Ring] })], true))).toBeCloseTo(192);
  });
  it('marks a height that is not known with a negative top, on the walls and on the roof', () => {
    const s = buildShell([b({ known: false, height: 9 })], true);
    for (let i = 0; i < s.count; i++) expect(s.tops[i]).toBe(-9);
  });
  it('skips a degenerate footprint and gives the geometry its attributes', () => {
    const s = buildShell([b({ ring: [[0, 0], [1, 0], [0, 0]] }), b()], true);
    expect(s.count).toBe(30);
    const g = shellGeometry(s);
    for (const name of ['position', 'uv', 'normal', 'aTop', 'aSeed', 'aEdge']) expect(g.getAttribute(name).count, name).toBe(30);
  });
});

describe('the material', () => {
  it('starts off and takes the look\'s numbers', () => {
    const u = styleUniforms();
    expect(u.uStyle.value).toBe(0);
    applyStyle(u, { ...buildingStyleDefaults(), style: 'brick' }, 'brick', false);
    expect(u.uStyle.value).toBe(1);
    expect(u.uBrick.value.x).toBeCloseTo(6.4); expect(u.uBrick.value.y).toBeCloseTo(1.92);
    applyStyle(u, buildingStyleDefaults(), 'rainbow', false); expect(u.uStyle.value).toBe(2);
    applyStyle(u, buildingStyleDefaults(), 'neon', false); expect(u.uStyle.value).toBe(3);
    applyStyle(u, buildingStyleDefaults(), 'toon', false); expect(u.uStyle.value).toBe(4);
    expect(u.uToonWin.value.x).toBeCloseTo(3.2); expect(u.uToonWin.value.z).toBe(1);
    expect(u.uToonLight.value.x).toBeLessThan(0); expect(u.uToonLight.value.y).toBeGreaterThan(0);
    applyStyle(u, buildingStyleDefaults(), 'off', false); expect(u.uStyle.value).toBe(0);
  });
  it('toon is relief only: its walls write black with an alpha, its roofs white with an alpha, never a color', () => {
    const toon = STYLE_FRAG.slice(STYLE_FRAG.indexOf('if (uStyle == 4)'), STYLE_FRAG.indexOf('if (uStyle == 2)'));
    expect(toon).toContain('gl_FragColor = vec4(vec3(l), l)');
    expect(toon).toContain('gl_FragColor = vec4(0.0, 0.0, 0.0, dark)');
    expect(toon).not.toMatch(/uNeonA|uNeonB|hsv2rgb|uUnknown/);
    // the windows only where the height is measured (vTop > 0), like the neon's floor lines
    expect(toon).toContain('vTop > 0.0');
  });
  it('holds the clock and the blink with reduced motion', () => {
    const look = { ...buildingStyleDefaults(), rainbow: { ...BUILDING_STYLE.rainbow, speed: 0.2 }, neon: { ...BUILDING_STYLE.neon, flicker: 0.5 } };
    const u = styleUniforms();
    applyStyle(u, look, 'neon', false); tickStyle(u, look, 2, false);
    expect(u.uNeon.value.w).toBe(0.5); expect(u.uTime.value).toBe(2); expect(u.uRainbowLook.value.z).toBeCloseTo(0.4);
    applyStyle(u, look, 'neon', true); tickStyle(u, look, 2, true);
    expect(u.uNeon.value.w).toBe(0); expect(u.uTime.value).toBe(0); expect(u.uRainbowLook.value.z).toBe(0);
  });
  it('is the same at the same time (an export draws every frame from its own time)', () => {
    const u = styleUniforms(), v = styleUniforms(), look = { ...buildingStyleDefaults(), rainbow: { ...BUILDING_STYLE.rainbow, speed: 0.07 } };
    tickStyle(u, look, 13.25, false); tickStyle(v, look, 1, false); tickStyle(v, look, 13.25, false);
    expect(u.uRainbowLook.value.z).toBe(v.uRainbowLook.value.z);
  });
  it('blends premultiplied over the map, without writing depth, and declares what the shaders use', () => {
    const m = styleMaterial(styleUniforms());
    expect(m.transparent).toBe(true); expect(m.depthWrite).toBe(false);
    for (const name of Object.keys(styleUniforms())) expect(STYLE_FRAG.includes(name), name).toBe(true);
    for (const name of ['aTop', 'aSeed', 'aEdge']) expect(STYLE_VERT.includes(`attribute`) && STYLE_VERT.includes(name), name).toBe(true);
    // The brick and the studs are relief: white or black with an alpha, never a color of their own.
    expect(STYLE_FRAG).toContain('vec4(vec3(lum), lum) : vec4(0.0, 0.0, 0.0, -lum)');
    expect(STUD_FRAG).toContain('vec4(vec3(lum), lum) : vec4(0.0, 0.0, 0.0, -lum)');
  });
});

describe('the studs', () => {
  const city = (n: number): StyleBuilding[] => Array.from({ length: n }, (_, i) => b({ ring: square(16, i * 20, 0), seed: i / n }));
  it('stand on the roofs, on the ground\'s height', () => {
    const p = studPlaces([b({ ground: 340 })], 1.6, 20000);
    expect(p.length / 3).toBe(100);
    for (let i = 0; i < 100; i++) expect(p[i * 3 + 2]).toBe(352);
  });
  it('stay within the budget on a whole city: whole buildings, nearest first', () => {
    const p = studPlaces(city(30000), 1.6, BUILDING_STYLE.brick.maxStuds);
    expect(p.length / 3).toBe(20000);
    expect(studPlaces(city(50), 1.6, 250).length / 3).toBe(200);
    expect(studPlaces(city(50), 1.6, 0).length).toBe(0);
  });
  it('are one instanced mesh of a low cylinder', () => {
    const p = studPlaces(city(3), 1.6, 20000);
    const mesh = studMesh(p, 1.6, styleMaterial(styleUniforms()));
    expect(mesh.count).toBe(300); expect(mesh.isInstancedMesh).toBe(true);
    const g = studGeometry(1.6); g.computeBoundingBox();
    expect(g.boundingBox!.min.z).toBeCloseTo(0); expect(g.boundingBox!.max.z).toBeCloseTo(0.336); expect(g.boundingBox!.max.x).toBeGreaterThan(0.44); expect(g.boundingBox!.max.x).toBeLessThanOrEqual(0.4801);
    expect(g.getAttribute('position').count).toBeLessThan(200);
  });
});

describe('the walls layer', () => {
  it('holds no style mesh and no studs while the kit is off, and takes a look without a map', async () => {
    const { CityLayer } = await import('./city-layer');
    const layer = new CityLayer('cluj/buildings', { warm: '#ffd166', cool: '#b4c3f3' });
    const scene = (layer as unknown as { scene: { children: unknown[] } }).scene;
    expect(scene.children.length).toBe(0); expect(layer.studCount).toBe(0);
    layer.setBuildingStyle(buildingStyleDefaults(), 'ramp');
    layer.setBuildingStyle({ ...buildingStyleDefaults(), style: 'rainbow' }, 'ramp');
    expect((layer as unknown as { styleDrawn: string }).styleDrawn).toBe('off');
    layer.setBuildingStyle({ ...buildingStyleDefaults(), style: 'rainbow' }, 'mono', [0, 0, 1]);
    expect((layer as unknown as { styleDrawn: string }).styleDrawn).toBe('rainbow');
    expect(scene.children.length).toBe(0);
  });
});
