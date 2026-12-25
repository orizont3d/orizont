import { describe, expect, it } from 'vitest';
import { productName } from './demo';

describe('productName', () => {
  it('keeps the product name outside the demo', () => {
    expect(productName('en', false)).toBe('MapTheClouds Map Stories');
    expect(productName('ro', false)).toBe('MapTheClouds Map Stories');
  });
  it('uses a neutral title in the demo', () => {
    expect(productName('en', true)).toBe('Demo');
    expect(productName('ro', true)).toBe('Demo');
  });
});
