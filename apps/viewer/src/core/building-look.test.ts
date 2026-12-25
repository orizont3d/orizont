import { describe, expect, it } from 'vitest';
import { historicBuilding } from './building-look';

describe('historic buildings', () => {
  it('knows them by the pipeline flag, the kind or the year', () => {
    expect(historicBuilding({ historic: 1 })).toBe(true);
    expect(historicBuilding({ kind: 'church' })).toBe(true);
    expect(historicBuilding({ year: 1885 })).toBe(true);
    expect(historicBuilding({ kind: 'apartments', year: 1972 })).toBe(false);
    expect(historicBuilding({ year: 0 })).toBe(false);
    expect(historicBuilding(null)).toBe(false);
  });
});
