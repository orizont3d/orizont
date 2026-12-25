import { describe, expect, it } from 'vitest';
import { ROOMS, roomHit, roomsNow, setRooms } from './rooms';
import { fxDefaults } from '../core/fx';

describe('#179 the rooms behind the lit windows', () => {
  it('is off by default (depth 0 to the shader)', () => { expect(fxDefaults().rooms.enabled).toBe(false); setRooms(ROOMS); expect(roomsNow().depth).toBe(0); });
  it('sees the back wall straight on, the floor looking down, the ceiling looking up, a side from an angle', () => {
    expect(roomHit(0, 0, 3, 3.2, 5, [0, 0, 1]).surface).toBe('back');
    expect(roomHit(0, 0, 3, 3.2, 5, [0, -0.6, 0.8]).surface).toBe('floor');
    expect(roomHit(0, 0, 3, 3.2, 5, [0, 0.6, 0.8]).surface).toBe('ceiling');
    expect(roomHit(0, 0, 3, 3.2, 5, [0.8, 0, 0.6]).surface).toBe('side');
  });
  it('is darker the deeper the hit, brightest on the ceiling', () => {
    expect(roomHit(0, 0, 3, 3.2, 5, [0, 0, 1]).shade).toBeCloseTo(0.62, 6);
    expect(roomHit(0, 0, 3, 3.2, 5, [0, 0.95, 0.31]).shade).toBeGreaterThan(roomHit(0, 0, 3, 3.2, 5, [0, -0.95, 0.31]).shade);
    setRooms({ ...ROOMS, enabled: true }); expect(roomsNow().depth).toBe(5); setRooms(ROOMS);
  });
});
