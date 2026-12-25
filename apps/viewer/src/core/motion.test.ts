import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion, stillChosen } from './motion';

describe('reduced motion', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is off outside a browser', () => {
    expect(prefersReducedMotion()).toBe(false);
    expect(stillChosen()).toBe(false);
  });
  it('follows the app switch kept in the browser', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'od:still' ? '1' : null) });
    vi.stubGlobal('window', {});
    expect(stillChosen()).toBe(true);
    expect(prefersReducedMotion()).toBe(true);
  });
  it('is off when the storage throws', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(stillChosen()).toBe(false);
  });
});
