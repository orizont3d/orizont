import { describe, expect, it } from 'vitest';
import * as views from './debug-views';

const GLSL3 = ['flat', 'smooth', 'centroid', 'sample', 'patch', 'subroutine', 'layout', 'precise', 'invariant', 'switch', 'case', 'default', 'input', 'output', 'filter', 'active', 'common', 'shared', 'half', 'fixed', 'long', 'short', 'class', 'union', 'inline'];
const declared = (src: string) => Array.from(src.matchAll(/\b(?:float|int|bool|[biu]?vec[234]|mat[234])\s+([A-Za-z_]\w*)\s*[=;,)]/g), (m) => m[1]);

describe('the depth and UV debug views', () => {
  it('declare no GLSL ES 3 reserved word as a name', () => {
    for (const [name, src] of Object.entries(views)) {
      if (typeof src !== 'string') continue;
      expect(declared(src).filter((v) => GLSL3.includes(v)), name).toEqual([]);
    }
  });
  it('each shader has a main and the UV pair shares its varying', () => {
    for (const s of [views.DEPTH_VERT, views.DEPTH_FRAG, views.UV_VERT, views.UV_FRAG]) expect(s).toContain('void main()');
    expect(views.UV_VERT).toContain('varying vec2 vUv;');
    expect(views.UV_FRAG).toContain('varying vec2 vUv;');
  });
  it('braces balance', () => {
    for (const [name, src] of Object.entries(views)) if (typeof src === 'string') expect(src.split('{').length, name).toBe(src.split('}').length);
  });
});
