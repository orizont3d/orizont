import { describe, expect, it } from 'vitest';
import { asanohaPath, asanohaSvg } from './kumiko';

describe('kumiko-like motif', () => {
  it('draws one outline and six spokes per cell, deterministically', () => {
    const p = asanohaPath(3, 2, 10);
    expect((p.match(/M/g) ?? []).length).toBe(3 * 2 * 7);
    expect(asanohaPath(3, 2, 10)).toBe(p);
  });
  it('the SVG carries the colours, a label and no NaN', () => {
    const s = asanohaSvg(4, 3, 12, '#112233', '#f5f0e1');
    expect(s).toContain('stroke="#112233"');
    expect(s).toContain('fill="#f5f0e1"');
    expect(s).toContain('aria-label=');
    expect(s).not.toContain('NaN');
  });
});

import { kumikoOf } from './kumiko';
describe('fx.kumiko', () => {
  it('is off by default and keeps size and opacity in range', () => {
    expect(kumikoOf(undefined).enabled).toBe(false);
    expect(kumikoOf({ kumiko: { enabled: true, size: 1, opacity: 5 } })).toMatchObject({ enabled: true, size: 8, opacity: 1 });
  });
});
