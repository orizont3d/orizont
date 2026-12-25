import { describe, expect, it } from 'vitest';
import { seasonOf, treeColourExpression } from './tree-season';

describe('trees by the real season', () => {
  it('turns golden-rust from mid-October, bare from late November to March', () => {
    expect(seasonOf('2026-07-10')).toBe('summer');
    expect(seasonOf('2026-10-22')).toBe('autumn');
    expect(seasonOf('2026-11-30')).toBe('bare');
    expect(seasonOf('2027-02-01')).toBe('bare');
    expect(seasonOf('2027-04-20')).toBe('spring');
  });

  it('keeps the evergreen genera green whatever the date', () => {
    const e = JSON.stringify(treeColourExpression('2026-11-30'));
    expect(e).toContain('"pinus"');
    expect(e).toContain('#2f5d3a');
    expect(e).toContain('#8a7a68');
  });
});
