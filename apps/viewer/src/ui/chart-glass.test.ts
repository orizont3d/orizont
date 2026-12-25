// Every card that carries a chart keeps its glass inside one band, on every day.
import { describe, expect, it } from 'vitest';
import { CHART_GLASS, GLASS_ALPHA } from './clip-theme';

describe('the charts\' background, one band for every day', () => {
  it('the band is narrow and high; the step card and the bare chart stand inside it', () => {
    expect(CHART_GLASS.max - CHART_GLASS.min).toBeLessThanOrEqual(0.15);
    expect(CHART_GLASS.min).toBeGreaterThanOrEqual(0.8);
    for (const a of [GLASS_ALPHA, CHART_GLASS.bare]) { expect(a).toBeGreaterThanOrEqual(CHART_GLASS.min); expect(a).toBeLessThanOrEqual(CHART_GLASS.max); }
  });
});
