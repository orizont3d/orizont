import { describe, expect, it } from 'vitest';
import { LIGHTS_ON, lightsOnAt, lightsOnGain, setLightsOn, windowsGain } from './lights-on';

const story = { steps: [{ duration: 12, fx: { lightsOn: { enabled: true, seconds: 6, from: 0.2, delay: 0 } } }, { duration: 6, fx: {} }] } as never;

describe('The windows coming on', () => {
  it('is off by default and full when off or under reduced motion', () => {
    expect(LIGHTS_ON.enabled).toBe(false);
    expect(lightsOnGain(LIGHTS_ON, 0)).toBe(1);
    expect(lightsOnGain({ ...LIGHTS_ON, enabled: true }, 0, true)).toBe(1);
  });
  it('rises from `from` to 1 over the seconds, monotonic, a pure function of the clip time', () => {
    expect(lightsOnAt(story, 0)).toBeCloseTo(0.2, 6);
    expect(lightsOnAt(story, 6)).toBeCloseTo(1, 6);
    let prev = 0;
    for (let t = 0; t <= 6; t += 0.25) { const g = lightsOnAt(story, t); expect(g).toBeGreaterThanOrEqual(prev); prev = g; }
    expect(lightsOnAt(story, 3.3)).toBe(lightsOnAt(story, 3.3));
  });
  it('leaves a step that does not ask for it at full, and the shared gain clamps', () => {
    expect(lightsOnAt(story, 14)).toBe(1);
    setLightsOn(1.7); expect(windowsGain()).toBe(1);
    setLightsOn(0.3); expect(windowsGain()).toBe(0.3);
    setLightsOn(1);
  });
});

import { effectClock, setThemeEffectLooks } from './clock';
describe('From the theme (a preset or a tuned link)', () => {
  it('a step without its own entry takes the theme\'s; the step\'s wins', () => {
    const s = { steps: [{ duration: 10, fx: {} }, { duration: 10, fx: { lightsOn: { enabled: false } } }] } as never;
    setThemeEffectLooks({ lightsOn: { enabled: true, seconds: 6, from: 0.2, delay: 0 } });
    effectClock(s, 0); expect(windowsGain()).toBeCloseTo(0.2, 6);
    effectClock(s, 10.5); expect(windowsGain()).toBe(1);
    setThemeEffectLooks({}); effectClock(null, 0);
  });
});
