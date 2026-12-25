import { describe, expect, it } from 'vitest';
import { commitOf } from './build-stamp.ts';

describe('the build stamp', () => {
  it('names the commit, marks a dirty tree, and says unknown outside git', () => {
    expect(commitOf((c) => (c.startsWith('git rev-parse') ? 'abc1234\n' : ''))).toBe('abc1234');
    expect(commitOf((c) => (c.startsWith('git rev-parse') ? 'abc1234\n' : ' M apps/viewer/src/App.tsx\n'))).toBe('abc1234-dirty');
    expect(commitOf(() => { throw new Error('not a git repository'); })).toBe('unknown');
    // The bundle report a check rewrites is left out of the look, as the check's own clean-tree test does
    let asked = '';
    expect(commitOf((c) => { if (c.startsWith('git status')) asked = c; return c.startsWith('git rev-parse') ? 'abc1234\n' : ''; })).toBe('abc1234');
    expect(asked).toContain("':(top)'");
  });
});
