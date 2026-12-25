import { describe, expect, it } from 'vitest';
import { hengeDays } from './henge';

describe('the sun along the street', () => {
  it('finds Manhattanhenge on 42nd Street (its OSM bearing) at the end of May and in mid-July', () => {
    const days = hengeDays(299.44, 40.758, -73.985, 2026);
    expect(days).toHaveLength(2);
    const [may, jul] = days.map((d) => d.date);
    expect(may >= '2026-05-25' && may <= '2026-05-31').toBe(true);
    expect(jul >= '2026-07-10' && jul <= '2026-07-18').toBe(true);
  });

  it('moves the dates towards the solstice for a raised horizon (a skyline across the river)', () => {
    const flat = hengeDays(299.44, 40.758, -73.985, 2026);
    const raised = hengeDays(299.44, 40.758, -73.985, 2026, 'sunset', 0.6, 0.6);
    expect(raised[0].date > flat[0].date).toBe(true);
    expect(raised[1].date < flat[1].date).toBe(true);
  });

  it('finds none for a street the sun never sets along', () => {
    expect(hengeDays(0, 46.77, 23.59, 2026)).toEqual([]);
  });

  it('finds the winter sunrise along the same grid (the "reverse" Manhattanhenge, December / January)', () => {
    const days = hengeDays(299, 40.758, -73.985, 2026, 'sunrise');
    expect(days.length).toBeGreaterThanOrEqual(1);
    expect(days.every((d) => d.date < '2026-02-15' || d.date > '2026-11-20')).toBe(true);
  });
});
