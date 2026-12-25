import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('./tree-bloom-layer.ts', import.meta.url), 'utf8');
const between = (from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const vert = between('const VERT = ', 'const FRAG = '), frag = between('const FRAG = ', 'export class TreeBloomLayer');

describe('the tree bloom layer', () => {
  it('draws every visible quad at the size it always had: the offset is unchanged, the cull reads the same terms', () => {
    const offset = 'c.xy += position.xy * extent * dotPx * (2.0 / uView) * uCamDist;';
    expect(vert).toContain(offset);
    expect(vert).toContain('vec2 halfNdc = abs(extent * dotPx * (2.0 / uView) * uCamDist / c.w);');
    // The cull only moves a quad off screen; nothing scales the offset.
    expect(vert).toContain('if (abs(ctr.x) - halfNdc.x > 1.0 || abs(ctr.y) - halfNdc.y > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }');
    expect(vert).not.toMatch(/uCamDist \* min\(/);
    expect(vert).not.toMatch(/SPRITE_MAX|clamp\(extent|min\(extent/);
    // The cull comes before the offset, on the centre alone (the four corners share c).
    expect(vert.indexOf('halfNdc')).toBeLessThan(vert.indexOf(offset));
  });
  it('leaves a transparent texel before the leaf loop, and only there', () => {
    const loop = frag.indexOf('for (int i = 0; i < 5; i++)');
    const early = frag.indexOf('if (rr > max(radius + aa, ringA > 0.0 ? ringR + band : 0.0)) discard;');
    const dark = frag.indexOf('if (vGain <= 0.0 || (glow <= 0.0 && ringA <= 0.0)) discard;');
    expect(early).toBeGreaterThan(0); expect(dark).toBeGreaterThan(0);
    expect(early).toBeLessThan(loop); expect(dark).toBeLessThan(loop);
    // The same shape and ring as before, on the one distance.
    expect(frag).toContain('float d = mix(rr - radius, dLeaf, leaves);');
    expect(frag).toContain('float shock = 1.0 - smoothstep(0.0, band, abs(rr - ringR));');
    expect(frag).toContain('if (al < 0.004) discard;');
  });
  it('an export draws the trees in windows with the GPU finished between, live all at once; the same pixels', async () => {
    const { EXPORT_WINDOW } = await import('./tree-bloom-layer');
    expect(EXPORT_WINDOW).toBeGreaterThanOrEqual(8); expect(EXPORT_WINDOW).toBeLessThanOrEqual(64);
    // The window is a cull on the instance index alone (nothing else in the shader reads it): the drawn quads are the same.
    expect(vert).toContain('|| aIndex < uWindow.x || aIndex >= uWindow.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }');
    expect(vert.split('uWindow').length - 1).toBe(4); // the comment, the uniform, the two bounds
    expect(frag).not.toContain('uWindow');
    const render = between('  render(gl: WebGLRenderingContext', '\n  }\n}');
    expect(render).toContain('const win = exporting() ? EXPORT_WINDOW : n');
    expect(render).toContain('if (win < n) gl.finish();');
    expect(render).toContain('w.set(0, 1e9);');
    // Inputs that are not finite skip the frame instead of drawing quads anywhere.
    expect(render).toMatch(/every\(\(v\) => Number\.isFinite\(v as number\)\)/);
  });
  it('in an export the look shows nothing until the step\'s own clock is set (no end state drawn at the first frame)', () => {
    const order = readFileSync(new URL('../map/tree-order.ts', import.meta.url), 'utf8');
    expect(order).toContain('if (exporting()) { const s0 = treeOrderNow(); if (s0 !== null) show(s0); return; }');
    expect(order).not.toContain('show(treeOrderNow() ?? end)');
    const exportTsx = readFileSync(new URL('../ui/VideoExport.tsx', import.meta.url), 'utf8');
    expect(exportTsx).toMatch(/\{ setTreeOrder\(null\); await withTimeout\(applyStep\(st\)/);
  });
  it('never reads the trees inside the frame being drawn: build() runs from its timer only, and the step waits for the first', () => {
    const render = between('  render(gl: WebGLRenderingContext', '\n  }\n}');
    expect(render).not.toContain('this.build()');
    expect(render).toContain('if (!this.mesh) { if (this.dirty || this.known < 0) this.scheduleBuild(); return; }');
    const calls = src.split('this.build()').length - 1;
    expect(calls).toBe(1);
    const schedule = between('  private scheduleBuild()', '\n  }');
    expect(schedule).toContain('this.build()');
    expect(schedule).toContain("exporting() ? 0 : BUILD_LATER");
    expect(src).toContain('readonly ready = new Promise<void>');
    const order = readFileSync(new URL('../map/tree-order.ts', import.meta.url), 'utf8');
    expect(order).toContain('await layer.ready;');
  });
});
