import { describe, expect, it } from 'vitest';
import { inversionAt, islandCaption } from './island';
import type { CloudSnapshot } from './real-clouds';

const snap: CloudSnapshot = { start: '2026-12-01T00:00', hours: 3, cover: [90, 90, 40], low: [95, 60, 85], mid: [10, 10, 70], high: [0, 0, 0], wind_kmh: [], wind_from: [] };

describe('the floating island', () => {
  it('calls the cloud sea real only at an hour of an inversion', () => {
    expect(inversionAt(snap, '2026-12-01T00:20')).toBe(true);
    expect(inversionAt(snap, '2026-12-01T01:00')).toBe(false); // low deck open
    expect(inversionAt(snap, '2026-12-01T02:00')).toBe(false); // mid deck closed
    expect(inversionAt(snap, '2026-12-05T00:00')).toBeNull();
    expect(inversionAt(null, '2026-12-01T00:00')).toBeNull();
  });
  it('says which it is', () => {
    expect(islandCaption(true, '1 Dec 2026', 'en')).toBe('real cloud inversion, 1 Dec 2026 (Open-Meteo)');
    expect(islandCaption(null, '', 'ro')).toBe('atmosfera stilizată');
    expect(islandCaption(false, '', 'en')).toBe('stylised atmosphere');
  });
});

