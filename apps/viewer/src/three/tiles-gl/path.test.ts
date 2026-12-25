import { describe, expect, it } from 'vitest';
import { isWebGL2, tiles3dPath } from './path';

describe('tiles3dPath', () => {
  it("is the map's WebGL 2 context by default", () => {
    expect(tiles3dPath('?f=tiles3d&tiles=/data/t/tileset.json', true).path).toBe('gl');
  });
  it('keeps the overlay when the link asks for it', () => {
    expect(tiles3dPath('?f=tiles3d&tiles3d=overlay', true)).toEqual({ path: 'overlay', reason: 'asked in the link (?tiles3d=overlay)' });
  });
  it('falls back to the overlay when the map is not on WebGL 2, even if gl is asked', () => {
    expect(tiles3dPath('?tiles3d=gl', false).path).toBe('overlay');
  });
  it('takes ?tiles3d=gl and ignores an unknown value', () => {
    expect(tiles3dPath('?tiles3d=GL', true).reason).toMatch(/asked/);
    expect(tiles3dPath('?tiles3d=webgpu', true).path).toBe('gl');
  });
});

describe('isWebGL2', () => {
  it('tells a WebGL 2 context by its 3D textures', () => {
    expect(isWebGL2({ texImage3D: () => undefined })).toBe(true);
    expect(isWebGL2({})).toBe(false);
    expect(isWebGL2(null)).toBe(false);
  });
});
