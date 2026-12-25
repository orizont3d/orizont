import { describe, expect, it } from 'vitest';
import { CLASS_GLOW, NEON_STREETS, ROAD_CLASSES, neonPaint } from './neon-streets';
import { fxDefaults } from '../core/fx';

describe('The streets\' halo', () => {
  it('is off by default', () => { expect(fxDefaults().neonStreets.enabled).toBe(false); });
  it('glows most on the main roads, less down the classes', () => {
    for (let i = 1; i < ROAD_CLASSES.length; i++) expect(CLASS_GLOW[ROAD_CLASSES[i]]).toBeLessThanOrEqual(CLASS_GLOW[ROAD_CLASSES[i - 1]]);
  });
  it('is dark by day, the theme\'s warm light unless set', () => {
    expect((neonPaint(NEON_STREETS, '#ffd166', 0, 46.76)['line-opacity'] as unknown[])[1]).toBe(0);
    expect(neonPaint(NEON_STREETS, '#ffd166', 1, 46.76)['line-color']).toBe('#ffd166');
    expect(neonPaint({ ...NEON_STREETS, color: '#ff00aa' }, '#ffd166', 1, 46.76)['line-color']).toBe('#ff00aa');
    expect((neonPaint({ ...NEON_STREETS, gain: 3 }, '#ffd166', 1, 46.76)['line-opacity'] as unknown[])[1]).toBe(1);
  });
});
