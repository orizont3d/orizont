// A page folder name made from a title.
import { describe, expect, it } from 'vitest';
import { publishId, slug } from './model';

describe('slug', () => {
  it('makes a lower-case name of letters, digits and single dashes', () => {
    expect(slug('Hello, World!')).toBe('hello-world');
    expect(slug('  --Țară și „Cluj”--  ')).toBe('tara-si-cluj');
    expect(slug('!!!')).toBe('map');
    expect(slug('')).toBe('map');
    expect(slug('x'.repeat(100))).toHaveLength(64);
    expect(publishId('my-page')).toBe('my-page');
    expect(publishId('My Page')).toBe('my-page');
    expect(publishId(42, 'Title')).toBe('title');
  });

  it('stays fast on a long run of dashes and punctuation', () => {
    const t0 = performance.now();
    expect(slug(`a${'-'.repeat(100_000)}!b${'- '.repeat(50_000)}`)).toBe('a-b');
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
