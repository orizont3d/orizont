// The streams the relief asks for are off by default and in the tune panel.
import { describe, expect, it } from 'vitest';
import { fxDefaults } from './fx';
import { FX_FAMILIES } from './fx-families';

describe('the streams the relief asks for', () => {
  it('are off by default and in the tune panel', () => {
    expect(fxDefaults().modelStreams.enabled).toBe(false);
    expect(FX_FAMILIES.some((f) => f.id === 'modelStreams')).toBe(true);
  });
});
