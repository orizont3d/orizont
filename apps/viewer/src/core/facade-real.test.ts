// The realistic facade: its pure twins, and the shader's text checked for what cannot be compiled here.
import { describe, expect, it } from 'vitest';
import { FACADE_PLANTS, FACADE_REAL, groundFloorY, ROOF_GARDEN, ROOF_SOLAR, roofBlocks, roofFrame, roofUv, solarShare, sunTint } from './facade-real';
import { methodLine, effectSources } from '../fx/sources';
import volumesSource from '../three/volumes-layer.ts?raw';
import { FACADE_HOOKS_GLSL } from '../three/facade-hooks';
import { WINDOW_GLSL } from '../three/city-shaders';

describe('the sun on the facades', () => {
  it('is amber and weak at the horizon, white and full high up, off once set', () => {
    expect(sunTint(-5).strength).toBe(0);
    expect(sunTint(0).color).toEqual([1.0, 0.62, 0.36]);
    expect(sunTint(3).strength).toBeGreaterThan(0.1);
    expect(sunTint(3).strength).toBeLessThan(0.9);
    expect(sunTint(40)).toEqual({ color: [1.0, 0.97, 0.92], strength: 1 });
  });
});

describe('the roof gardens follow the pipeline\'s green_roof_ha rule', () => {
  it('flags the roofs through core/green-roof.ts (one rule in one place)', () => {
    expect(volumesSource).toContain("import { greenRoof } from '../core/green-roof';");
    expect(volumesSource).toContain('green: greenRoof(p) ? 1 : 0');
  });
});

describe('the facade is off unless a step asks', () => {
  it('defaults off, plants and gardens too', () => {
    expect(FACADE_REAL.enabled).toBe(false); expect(FACADE_PLANTS.enabled).toBe(false); expect(ROOF_GARDEN.enabled).toBe(false);
  });
});

// GLSL ES 3.00 keywords as names stop the whole shader: checked on the new text too.
const GLSL3_KEYWORDS = ['flat', 'smooth', 'centroid', 'sample', 'patch', 'subroutine', 'layout', 'precise', 'invariant', 'switch', 'case', 'default', 'uint', 'input', 'output', 'filter', 'sizeof', 'cast', 'namespace', 'using', 'resource', 'coherent', 'volatile', 'restrict', 'readonly', 'writeonly', 'shared', 'common', 'partition', 'active', 'asm', 'class', 'union', 'enum', 'typedef', 'template', 'this', 'goto', 'inline', 'noinline', 'public', 'static', 'extern', 'external', 'interface', 'long', 'short', 'double', 'half', 'fixed', 'unsigned', 'superp'];
const declared = (src: string) => Array.from(src.matchAll(/\b(?:float|int|bool|[biu]?vec[234]|mat[234])\s+([A-Za-z_]\w*)\s*[=;,)]/g), (m) => m[1]);

describe('the volumes shader', () => {
  const frag = volumesSource.slice(volumesSource.indexOf('const FRAG ='), volumesSource.indexOf('type Spec ='));
  it('declares no GLSL ES 3 keyword as a name', () => {
    for (const src of [frag, FACADE_HOOKS_GLSL, WINDOW_GLSL]) expect(declared(src).filter((v) => GLSL3_KEYWORDS.includes(v))).toEqual([]);
  });
  it('lights the windows with the shared block and leaves the green hooks for review', () => {
    expect(frag).toContain('${WINDOW_GLSL}');
    expect(frag).toContain('${FACADE_HOOKS_GLSL}');
    expect(frag).toContain('windowLight(uv, seed, lit, vEdge, vWorld, bounce)');
    expect(FACADE_HOOKS_GLSL).toContain('vec3 facadeGreen(vec3 c, vec2 uv, vec2 cell, vec2 f, float seed, vec3 world)');
    expect(FACADE_HOOKS_GLSL).toContain('vec3 roofGarden(vec3 c, vec3 world, float seed, float sunUp)');
    expect(frag).toContain('roofGarden(col, vWorld, seed, sunUp)');
    expect(frag).toContain('facadeGreen(col, uv, floor(g), f, seed, vWorld)');
    // W2's shadows: the field is sampled in metres (precision), at the fragment's height above the ground
    expect(frag).toContain('${SUN_SHADOW_GLSL}');
    expect(frag).toContain('sunShadow(vec2(vWorld.x - uSunFieldLocal.x, uSunFieldLocal.y - vWorld.y), vH, n)');
    expect(volumesSource).toContain('toneMapped: false');
    // the glass' reflections are added after the diffuse light, not Lambert-lit
    expect(frag).toContain('col += reflAdd;');
    // The window panes' sky is a reflection added after the light, and the fill is the sky's, not the ground's brown
    expect(frag).toContain('reflAdd += skyW * fresW * inner * inWin * dayW');
    expect(frag).toContain('vec3 amb = mix(ground, skyAmb, 0.65 + 0.35 * n.z);');
    // The day's openings and plants take litDay (the drawn prism of an unknown height), the night's lights keep lit
    expect(frag).toContain('vec2 cell = windowGrid(vec2(uv.x * kxW, uv.y * kyW), vec4(vEdge.x * kxW, vEdge.y * kxW, vEdge.z, vEdge.w < 0.0 ? vEdge.w : vEdge.w * kxW), litDay * kyW, g, f, inWin, inside, whole, bayW)'); // fx.windows.vary: 1 at vary 0
    expect(frag).toContain('windowLight(uv, seed, lit, vEdge, vWorld, bounce)');
    expect(volumesSource).toContain('const litDay = lit === 0 || known || levels || !this.facade.unknownFull ? Math.abs(lit) : e.height;');
    expect(FACADE_REAL.unknownFull).toBe(true);
  });
  it('keeps every derivative out of a non-uniform branch', () => {
    // dFdx / dFdy / fwidth inside `if (<varies per fragment>)` are undefined on some GPUs; the only branches that hold
    // them here are the uniform ones (uFacade, uPlants, uGarden) or the per-building ones (roof, the material k).
    const lines = frag.split('\n');
    let depth = 0; const stack: string[] = [];
    for (const l of lines) {
      const open = (l.match(/\{/g) ?? []).length, close = (l.match(/\}/g) ?? []).length;
      const cond = l.match(/if \((.*)\)\s*\{/);
      if (/dFdx|dFdy|fwidth/.test(l)) for (const c of stack) expect(c, `derivative under: ${c}`).toMatch(/^(u[A-Z]\w* [<>] [\d.]+|!roof|k == \d+( \|\| k == \d+)?)$/);
      if (cond && open > close) stack.push(cond[1]);
      depth += open - close;
      for (let i = 0; i < close - open && stack.length; i++) stack.pop();
    }
    expect(depth).toBe(0);
  });
});

// The panels' rows ran along the map's axes, not along the building's walls.
describe('the roof\'s own frame for the panel rows', () => {
  const rect = (cx: number, cy: number, w: number, h: number, deg: number): [number, number][] => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const r = ([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]] as [number, number][]).map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c] as [number, number]);
    return r;
  };
  const deg = (r: number) => r * 180 / Math.PI;
  it('takes a rotated rectangle\'s own axis and size', () => {
    const f = roofFrame(rect(100, -50, 40, 18, 30));
    expect(deg(f.angle)).toBeCloseTo(30, 6);
    expect(f.size[0]).toBeCloseTo(40, 6); expect(f.size[1]).toBeCloseTo(18, 6);
  });
  it('folds the axis within 45 degrees of east, so the rows still face about south', () => {
    const f = roofFrame(rect(0, 0, 18, 40, 70)); // the long side at 70 degrees: the rows along its short side, at -20
    expect(deg(f.angle)).toBeCloseTo(-20, 6);
    expect(f.size[0]).toBeCloseTo(40, 6); expect(f.size[1]).toBeCloseTo(18, 6);
    expect(deg(roofFrame(rect(0, 0, 30, 20, 45)).angle)).toBeCloseTo(45, 6);
    expect(deg(roofFrame(rect(0, 0, 30, 20, 0)).angle)).toBeCloseTo(0, 6);
  });
  it('puts every roof point inside its rectangle, the corner at 0', () => {
    const ring = rect(7, 3, 25, 12, -12);
    const f = roofFrame(ring);
    const uvs = ring.map(([x, y]) => roofUv(f, x, y));
    for (const [u, v] of uvs) { expect(u).toBeGreaterThanOrEqual(-1e-6); expect(v).toBeGreaterThanOrEqual(-1e-6); expect(u).toBeLessThanOrEqual(f.size[0] + 1e-6); expect(v).toBeLessThanOrEqual(f.size[1] + 1e-6); }
    expect(Math.min(...uvs.map((p) => p[0]))).toBeCloseTo(0, 6); expect(Math.min(...uvs.map((p) => p[1]))).toBeCloseTo(0, 6);
  });
  it('aligns an L-shaped block with its walls', () => {
    // an L of 30 x 20 with a 15 x 10 notch, turned by 25 degrees
    const a = 25 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const L = ([[0, 0], [30, 0], [30, 10], [15, 10], [15, 20], [0, 20], [0, 0]] as [number, number][]).map(([x, y]) => [x * c - y * s, x * s + y * c] as [number, number]);
    const f = roofFrame(L);
    expect(deg(f.angle)).toBeCloseTo(25, 6);
    expect(f.size[0]).toBeCloseTo(30, 6); expect(f.size[1]).toBeCloseTo(20, 6);
    // every wall is then parallel or perpendicular to the rows
    for (let i = 0; i < L.length - 1; i++) {
      const [u0, v0] = roofUv(f, ...L[i]), [u1, v1] = roofUv(f, ...L[i + 1]);
      expect(Math.min(Math.abs(u1 - u0), Math.abs(v1 - v0))).toBeLessThan(1e-6);
    }
  });
  it('fills the rectangle with whole ~12 m blocks', () => {
    expect(roofBlocks([40, 18])).toEqual([40 / 3, 18 / 2]);
    expect(roofBlocks([5, 12])).toEqual([5, 12]);
  });
  it('is what the shader draws the panels and beds in', () => {
    const vert = volumesSource.slice(volumesSource.indexOf('const VERT ='), volumesSource.indexOf('const FRAG ='));
    expect(vert).toContain('vUv = aNormal.z == 0.0 ? vec2(aEdge.x, vH) : aRoofUv;');
    expect(volumesSource).toContain("geom.setAttribute('aRoofUv'");
    const frag = volumesSource.slice(volumesSource.indexOf('const FRAG ='), volumesSource.indexOf('type Spec ='));
    expect(frag).toContain('vec2 roofAxis = vec2(cos(vEdge.z), sin(vEdge.z)), roofAcross = vec2(-roofAxis.y, roofAxis.x);');
    expect(frag).toContain('solarBlock = step(hh(floor(sq / blk) * 1.7 + seed * 5.3), share);');
    expect(frag).not.toContain('jointLine(sq.x, 12.0, 1.2)');
  });
});

describe('the rooftop solar', () => {
  const frag = volumesSource.slice(volumesSource.indexOf('const FRAG ='), volumesSource.indexOf('type Spec ='));
  it('is off unless a step asks, ~45 % of the blocks by default', () => {
    expect(ROOF_SOLAR.enabled).toBe(false);
    expect(ROOF_SOLAR.share).toBeGreaterThanOrEqual(0.4); expect(ROOF_SOLAR.share).toBeLessThanOrEqual(0.5);
  });
  it('varies the share per building within +-20 %, clamped', () => {
    expect(solarShare(0.45, 0)).toBeCloseTo(0.36); expect(solarShare(0.45, 1)).toBeCloseTo(0.54);
    expect(solarShare(1, 1)).toBe(1); expect(solarShare(0, 0.5)).toBe(0);
  });
  it('sits on the same flagged roofs as the gardens and takes its blocks out of the garden', () => {
    expect(frag).toContain('if (uSolar > 0.001 && vGreen > 0.5) {');
    // The whole roof off the solar blocks is the garden (no membrane between the panels)
    expect(frag).toContain('float cover = beds2 * (1.0 - solarBlock);');
    // the share in the shader is the pure twin's
    expect(frag).toContain('clamp(uSolar * (0.8 + 0.4 * hh(vec2(seed * 13.0, 5.9))), 0.0, 1.0)');
    // facing the roof's south side: the module's normal leans across the rows (the roof's -y, within 45 degrees of
    // south); the row's shadow follows the real sun in that frame
    expect(frag).toContain('vec3 np = vec3(-roofAcross * 0.4226, 0.9063);');
    expect(frag).toContain('max(-dot(uSun.xy, roofAcross), 0.0) / max(uSun.z, 0.05)');
    // deterministic: no clock in the pattern
    const block = frag.slice(frag.indexOf('float solarBlock'), frag.indexOf('if (uGarden > 0.001'));
    expect(block).not.toMatch(/uTime|uClock|random/);
  });
  it('says it is illustrative, with no energy figure', () => {
    const looks = { roofSolar: { enabled: true } };
    expect(methodLine(looks, 'en')).toContain('rooftop solar');
    const src = effectSources(looks, { sources: { buildings: {} } } as never);
    expect(src[0].label.en).toBe('Rooftop solar and gardens are illustrative');
    expect(JSON.stringify(src)).not.toMatch(/kWh|MWh|GWh|kWp|MW\b/);
  });
});

// A varying's type was changed while another block compared it as a float, the
// shader stopped compiling and the volumes vanished behind the handshake. The types are checked here against every use,
// and the output's alpha path is pinned: whatever a look adds, the opacity and the discards do not move.
describe('the volumes shader keeps its types and its alpha path', () => {
  const src = volumesSource.slice(volumesSource.indexOf('const VERT ='), volumesSource.indexOf('type Spec ='));
  const decls = Array.from(src.matchAll(/\b(?:attribute|varying)\s+(float|vec[234])\s+(\w+);/g), (m) => [m[2], m[1]] as const);
  it('declares every attribute and varying with one type in the vertex and the fragment', () => {
    const byName = new Map<string, Set<string>>();
    for (const [name, type] of decls) byName.set(name, (byName.get(name) ?? new Set()).add(type));
    for (const [name, types] of byName) expect([...types], name).toHaveLength(1);
    expect(byName.get('aGreen')).toEqual(new Set(['float']));
    expect(byName.get('aLitDay')).toEqual(new Set(['float']));
  });
  it('uses a float as a float and a vector by its parts', () => {
    for (const [name, type] of decls) {
      if (type === 'float') expect(src, `${name} swizzled`).not.toMatch(new RegExp(`\\b${name}\\.[xyzw]`));
      else expect(src, `${name} compared whole`).not.toMatch(new RegExp(`\\b${name}\\s*[<>]`));
    }
  });
  it('writes the same opacity for every building and discards only in the bloom pass', () => {
    expect(src.match(/gl_FragColor = vec4\(c0 \* uOpacity, uOpacity\);/g)).toHaveLength(1);  // the plain look
    expect(src.match(/gl_FragColor = vec4\(col \* uOpacity, uOpacity\);/g)).toHaveLength(1); // the facade, known and unknown heights alike
    expect(src.match(/discard/g)).toHaveLength(1);
    expect(src).toContain('if (uBloomPass > 0.5) discard;');
    expect(src).not.toMatch(/litDay[^\n]*(uOpacity|discard|gl_FragColor)/);
  });
});


describe('the ground floor and the finishes change nothing until a look asks', () => {
  it('defaults: no taller ground floor, no plinth, no cornice', () => {
    expect(FACADE_REAL.groundFloor).toBe(0);
    expect(FACADE_REAL.plinth).toBe(0);
    expect(FACADE_REAL.cornice).toBe(0);
  });
  it('the ground floor remap: identity at 0, the first storey stretched, the grid above shifted down, continuous', () => {
    expect(groundFloorY(2.5, 3.2, 0)).toBe(2.5);
    expect(groundFloorY(0, 3.2, 4.5)).toBe(0);
    expect(groundFloorY(4.5, 3.2, 4.5)).toBeCloseTo(3.2);
    expect(groundFloorY(4.5 + 3.2, 3.2, 4.5)).toBeCloseTo(6.4);
    expect(groundFloorY(2.25, 3.2, 4.5)).toBeCloseTo(1.6);
  });
  it('the shader guards the three by their uniforms, so 0 leaves the fragment as before', () => {
    const frag = volumesSource.slice(volumesSource.indexOf('const FRAG ='), volumesSource.indexOf('type Spec ='));
    expect(frag).toContain('if (uGroundFloor > 0.0 && !roof)');
    expect(frag).toContain('uPlinth > 0.0');
    expect(frag).toContain('uCornice > 0.0');
  });
});
