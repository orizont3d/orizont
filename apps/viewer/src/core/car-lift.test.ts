// The landing pad and the car lift in place of the door and the tractor beam. The sequence as a pure
// function of the step's seconds: in, slowing, straight down, the pad sinking, the lid closing.
import { describe, expect, it } from 'vitest';
import { CAR_LIFT, CAR_LIFT_LABEL, LIFT_PHASES, PAD_RAISED, carLiftAt, carLiftLook, liftAt } from './car-lift';

const look = { ...CAR_LIFT, enabled: true, seconds: 6 };
const at = (u: number, still = false) => liftAt(u * 6, look, still);

describe('The landing pad and the car lift', () => {
  it('off by default; the step turns it on; the label text', () => {
    expect(CAR_LIFT.enabled).toBe(false);
    expect(carLiftLook({ carLift: { enabled: true } }).pad).toBe(CAR_LIFT.pad);
    expect(CAR_LIFT_LABEL.en).toBe('The landing pad and the car lift are illustrative');
  });

  it('the car comes in from afar, slowing (ease-out): most of the way in the first half of the approach', () => {
    const a0 = at(0).car, aEnd = at(LIFT_PHASES.approach[1]).car, aMid = at(LIFT_PHASES.approach[1] / 2).car;
    expect(Math.hypot(a0.x, a0.y)).toBeCloseTo(Math.hypot(CAR_LIFT.from[0], CAR_LIFT.from[1]), 3);
    expect(Math.hypot(aEnd.x, aEnd.y)).toBeLessThan(1e-6);
    expect(Math.hypot(aMid.x, aMid.y) / Math.hypot(a0.x, a0.y)).toBeLessThan(0.2);
  });

  it('then straight down over the pad, to rest on it; the pad sinks with it to the shaft\'s bottom; the lid closes', () => {
    const [d0, d1] = LIFT_PHASES.descend;
    for (let u = d0; u <= 1; u += 0.02) { const c = at(u).car; expect(Math.hypot(c.x, c.y)).toBeLessThan(1e-6); }
    expect(at(d0).car.z).toBeGreaterThan(at((d0 + d1) / 2).car.z);
    expect(at(d1).pad).toBe(PAD_RAISED);
    expect(at(d1).over).toBeCloseTo(0, 6);
    expect(at(LIFT_PHASES.lift[1]).pad).toBeCloseTo(-CAR_LIFT.depth, 6);
    expect(at(LIFT_PHASES.lift[1]).over).toBeCloseTo(0, 6);
    expect(at(LIFT_PHASES.lid[0]).lid).toBe(0);
    expect(at(1).lid).toBe(1);
    expect(at(1).car.shown).toBe(false);
  });

  it('reduced motion: the final still state at any time; the same time, the same frame', () => {
    for (const t of [0, 1.3, 4.9]) expect(liftAt(t, look, true)).toEqual(at(1));
    expect(liftAt(2.345, look)).toEqual(liftAt(2.345, look));
  });

  it('on the clip: only on a step with fx.carLift, timed from that step\'s start', () => {
    const s = { steps: [{ duration: 12, fx: {} }, { duration: 6, fx: { carLift: { enabled: true } } }, { duration: 8, fx: {} }] } as never;
    expect(carLiftAt(s, 5)).toBeNull();
    expect(carLiftAt(s, 12)).toEqual(at(0));
    expect(carLiftAt(s, 15)).toEqual(at(0.5));
    expect(carLiftAt(s, 20)).toBeNull();
    expect(carLiftAt(s, 13, true)).toEqual(at(1));
  });
});
