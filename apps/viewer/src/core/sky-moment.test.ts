import { describe, expect, it } from 'vitest';
import { altitude, moonLit, skyAt } from './sky-moment';
import { equatorial } from '../three/planets';

describe('the sky at a moment', () => {
  it('knows a full and a new Moon', () => {
    expect(moonLit(new Date('2026-10-26T04:12:00Z'))).toBeGreaterThan(0.97); // full Moon, 2026
    expect(moonLit(new Date('2026-10-10T15:50:00Z'))).toBeLessThan(0.04); // new Moon, 2026
  });
  it('puts the Sun high at noon in summer and below the horizon at midnight in Cluj', () => {
    const noon = new Date('2026-06-21T10:30:00Z');
    const s = equatorial('sun', noon);
    expect(altitude(s.ra, s.dec, 23.59, 46.77, noon)).toBeGreaterThan(64);
    expect(skyAt(23.59, 46.77, new Date('2026-06-21T22:30:00Z')).sunAltitude).toBeLessThan(-15);
  });
  it('sees Jupiter and Saturn together above Cluj after sunset', () => {
    const sky = skyAt(23.59, 46.77, new Date('2020-12-21T15:30:00Z'));
    expect(sky.planets).toContain('jupiter');
    expect(sky.planets).toContain('saturn');
  });
});
