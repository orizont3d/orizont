import { describe, expect, it } from 'vitest';
import { cleanGl, freeGl, type GlLike } from './gl-clean';

describe('the story 25 layers start from a clean GL state', () => {
  it('turns off what a previous layer left on: stencil, scissor, depth, culling, blending; full color mask; the whole buffer', () => {
    const on = new Set<number>([1, 2, 3, 4, 5]);
    const calls: string[] = [];
    const gl: GlLike = {
      STENCIL_TEST: 1, SCISSOR_TEST: 2, DEPTH_TEST: 3, CULL_FACE: 4, BLEND: 5, drawingBufferWidth: 2560, drawingBufferHeight: 1440,
      disable: (c) => { on.delete(c); }, colorMask: (...a) => calls.push(`mask ${a.join()}`), depthMask: (f) => calls.push(`depth ${f}`),
      viewport: (...a) => calls.push(`viewport ${a.join()}`),
    };
    cleanGl(gl);
    expect([...on]).toEqual([]);
    expect(calls).toEqual(['mask true,true,true,true', 'depth false', 'viewport 0,0,2560,1440']);
  });
});

describe('a story 25 layer frees what it made on the GPU', () => {
  it('deletes every texture, framebuffer, buffer and program it is given, and skips the empty ones', () => {
    const del: string[] = [];
    const gl = { deleteTexture: () => del.push('t'), deleteFramebuffer: () => del.push('f'), deleteBuffer: () => del.push('b'), deleteProgram: () => del.push('p') };
    const T = {} as WebGLTexture;
    expect(freeGl(gl, { textures: [T, T, null, undefined, T], framebuffers: [{} as WebGLFramebuffer], buffers: [{} as WebGLBuffer, null], programs: [{} as WebGLProgram] })).toBe(6);
    expect(del).toEqual(['t', 't', 't', 'f', 'b', 'p']);
  });
});
