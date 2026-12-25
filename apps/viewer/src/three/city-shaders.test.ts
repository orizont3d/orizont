// The GLSL of the lit windows has no compiler in the tests: its critical formulas have TypeScript twins tested here,
// and these tests check the shader still carries the same text, so the two cannot drift apart silently.
import { describe, expect, it } from 'vitest';
import { WINDOW_FRAG, WINDOW_GLSL, WINDOW_VERT } from './city-shaders';
import { fitBays } from './walls';
import { filteredPulse } from './pattern-glsl';
import carsSource from './cars-layer.ts?raw';

// GLSL ES 3.00 (WebGL2, three's `#version 300 es`) keeps these words; a variable named so stops the whole shader
// from compiling.
const GLSL3_KEYWORDS = ['flat', 'smooth', 'centroid', 'sample', 'patch', 'subroutine', 'layout', 'precise', 'invariant', 'switch', 'case', 'default', 'uint', 'uvec2', 'uvec3', 'uvec4', 'sampler3D', 'sampler2DArray', 'isampler2D', 'usampler2D', 'input', 'output', 'filter', 'sizeof', 'cast', 'namespace', 'using', 'resource', 'coherent', 'volatile', 'restrict', 'readonly', 'writeonly', 'atomic_uint', 'shared', 'common', 'partition', 'active', 'asm', 'class', 'union', 'enum', 'typedef', 'template', 'this', 'goto', 'inline', 'noinline', 'public', 'static', 'extern', 'external', 'interface', 'long', 'short', 'double', 'half', 'fixed', 'unsigned', 'superp', 'hvec2', 'hvec3', 'hvec4', 'dvec2', 'dvec3', 'dvec4', 'fvec2', 'fvec3', 'fvec4', 'sampler3DRect'];
const declared = (src: string) => Array.from(src.matchAll(/\b(?:float|int|bool|[biu]?vec[234]|mat[234])\s+([A-Za-z_]\w*)\s*[=;,)]/g), (m) => m[1]);

describe('the city shaders use no GLSL ES 3 keyword as a name', () => {
  it('declares no variable called flat, smooth, sample, patch, ...', async () => {
    const all = await import('./city-shaders');
    for (const [name, src] of Object.entries(all)) {
      if (typeof src !== 'string') continue;
      const bad = declared(src).filter((v) => GLSL3_KEYWORDS.includes(v));
      expect(bad, `${name} declares ${bad.join(', ')}`).toEqual([]);
    }
  });
});

describe('the lit windows shader and its twins', () => {
  it('fits whole bays between the corner piers', () => {
    expect(fitBays(10, 0.6, 3)).toEqual({ pier: 0.6, bays: 3, width: expect.closeTo(8.8 / 3, 9) });
    expect(fitBays(2, 0.6, 3)).toEqual({ pier: 0.4, bays: 1, width: expect.closeTo(1.2, 9) });
    expect(fitBays(10, -1, 3).pier).toBe(0); // a party wall
    expect(WINDOW_GLSL).toContain('float pier = min(max(edge.w, 0.0), edge.y * 0.2);');
    expect(WINDOW_GLSL).toContain('float bays = max(floor(inner / uCell.x + 0.5), 1.0);');
    expect(WINDOW_FRAG).toContain(WINDOW_GLSL); // the city layer and the volumes share the block
  });
  it('leaves a party wall and the coping blind', () => {
    expect(WINDOW_GLSL).toContain('step(0.0, edge.w)');
    expect(WINDOW_GLSL).toContain('lit - 0.32');
  });
  it('averages a window to its share of the cell far away', () => {
    // 3 x 3.2 m cells with a 1.4 x 1.5 m window: the far mean is the window's area share.
    const w = filteredPulse(0.4, 0.27, 0.73, 40) * filteredPulse(0.4, 0.28, 0.75, 40);
    expect(w).toBeCloseTo(0.46 * 0.47, 6);
    expect(WINDOW_GLSL).toContain('filteredPulse(g.x, uWin.x, uWin.y, fw.x) * filteredPulse(g.y, uWin.z, uWin.w, fw.y)');
  });
  it('declares the attributes the layer sets', () => {
    for (const a of ['float aSeed', 'float aLit', 'vec4 aEdge']) expect(WINDOW_VERT).toContain(`attribute ${a};`);
  });
});

// A performance contract: the cars are placed every frame, so placing them allocates nothing.
describe('the cars layer', () => {
  it('allocates no Three.js objects while placing the cars', () => {
    const body = carsSource.slice(carsSource.indexOf('private place('), carsSource.indexOf('// C14:'));
    expect(body.length).toBeGreaterThan(100);
    expect(body).not.toMatch(/new THREE\./);
    expect(body).toContain('addUpdateRange');
  });
});
