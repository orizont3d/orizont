import { describe, expect, it } from 'vitest';
import { simPhaseAt, simPosesAt, simTauAt, type StreetSim } from './street-sim';

const sim: StreetSim = {
  origin: [23.55, 46.766], k: 76000, m: 110540, sample: 0.1, stepDt: 0.05,
  tau: [0, 1, 2, 10],
  signal: { at: [23.5515, 46.7657], offset: 0, cycle: [[0, 47, 'green'], [47, 50, 'amber'], [50, 51, 'red'], [51, 66, 'red'], [66, 68, 'red'], [68, 70, 'redamber']] },
  vehicles: [
    { id: 0, kind: 'car', colour: 0.5, k0: 10, x: [0, 1, 2], y: [0, 0, 0], h: [Math.PI / 2, Math.PI / 2, Math.PI / 2] },
    { id: 1, kind: 'moto', colour: 0.1, k0: 0, x: [5], y: [5], h: [0] },
  ],
};

describe('the street simulation table', () => {
  it('maps the step second to the simulated second through the baked clock', () => {
    expect(simTauAt(sim, 0)).toBe(0);
    expect(simTauAt(sim, 0.075)).toBeCloseTo(1.5, 6);
    expect(simTauAt(sim, 99)).toBe(10);
  });
  it('places a vehicle between its samples and only while it is in the table', () => {
    const a = simPosesAt(sim, 1.05).find((p) => p.id === 0)!;
    expect(a.lng).toBeCloseTo(23.55 + 0.5 / 76000, 9);
    expect(a.bearing).toBeCloseTo(90, 6);
    expect(simPosesAt(sim, 0.9).some((p) => p.id === 0)).toBe(false);
    expect(simPosesAt(sim, 1.25).some((p) => p.id === 0)).toBe(false);
  });
  it('gives the same poses for the same second, every time (Play and export)', () => {
    expect(simPosesAt(sim, 1.13)).toEqual(simPosesAt(sim, 1.13));
  });
  it('reads the signal by the simulated clock', () => {
    expect(simPhaseAt(sim, 10)).toBe('green');
    expect(simPhaseAt(sim, 48)).toBe('amber');
    expect(simPhaseAt(sim, 60)).toBe('red');
    expect(simPhaseAt(sim, 69)).toBe('redamber');
    expect(simPhaseAt(sim, 71)).toBe('green');
  });
});
