// A custom layer never inherits the GL state the map's previous layer left (a raster's tile mask in the stencil, a
// scissor, a depth test, a color mask): each of the day's layers calls this first. Pure: takes the context, so a mock
// checks it (gl-clean.test.ts).
export interface GlLike {
  STENCIL_TEST: number; SCISSOR_TEST: number; DEPTH_TEST: number; CULL_FACE: number; BLEND: number;
  disable(cap: number): void; colorMask(r: boolean, g: boolean, b: boolean, a: boolean): void; depthMask(f: boolean): void;
  viewport(x: number, y: number, w: number, h: number): void; drawingBufferWidth: number; drawingBufferHeight: number;
}
export function cleanGl(gl: GlLike) {
  gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
  gl.colorMask(true, true, true, true); gl.depthMask(false);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
}

/** A custom layer frees all it made on the GPU when the map removes it (a style reload drops and re-adds the day's
 *  layers; without this, full-screen textures piled up and Play grew heavy). Nulls are skipped. */
export interface GlFree {
  deleteTexture(t: WebGLTexture | null): void; deleteFramebuffer(f: WebGLFramebuffer | null): void;
  deleteBuffer(b: WebGLBuffer | null): void; deleteProgram(p: WebGLProgram | null): void;
}
export function freeGl(gl: GlFree, r: { textures?: (WebGLTexture | null | undefined)[]; framebuffers?: (WebGLFramebuffer | null | undefined)[]; buffers?: (WebGLBuffer | null | undefined)[]; programs?: (WebGLProgram | null | undefined)[] }): number {
  let n = 0;
  for (const t of r.textures ?? []) if (t) { gl.deleteTexture(t); n++; }
  for (const f of r.framebuffers ?? []) if (f) { gl.deleteFramebuffer(f); n++; }
  for (const b of r.buffers ?? []) if (b) { gl.deleteBuffer(b); n++; }
  for (const p of r.programs ?? []) if (p) { gl.deleteProgram(p); n++; }
  return n;
}
