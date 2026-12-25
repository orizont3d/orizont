import { describe, expect, it } from 'vitest';
import { familyOf, silhouettePath } from './aircraft-family';

describe('the flight card silhouette', () => {
  it('reads the ADS-B category as a family, nothing without one', () => {
    expect(familyOf('A3')).toBe('large');
    expect(familyOf('a5')).toBe('heavy');
    expect(familyOf('A7')).toBe('rotor');
    expect(familyOf('B2')).toBeNull();
    expect(familyOf(null)).toBeNull();
  });

  it('draws a bigger outline for a heavier family', () => {
    const width = (p: string) => Math.max(...p.match(/[\d.]+/g)!.map(Number).filter((_, i) => i % 2 === 0));
    expect(width(silhouettePath('heavy'))).toBeGreaterThan(width(silhouettePath('light')));
  });
});
