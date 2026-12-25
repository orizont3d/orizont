import { describe, expect, it } from 'vitest';
import { crossingProgress, laneArrows, signalsAhead, speedState } from './drive-signs';

describe('the driving signs', () => {
  it('turns turn:lanes into an arrow per lane, and says nothing without the tag', () => {
    expect(laneArrows('left|through|through;right')).toEqual([['←'], ['↑'], ['↑', '→']]);
    expect(laneArrows('|none|weird')).toEqual([[''], [''], ['?']]);
    expect(laneArrows(null)).toBeNull();
  });
  it('counts the lights ahead on the way, not behind or beside', () => {
    const pts = [{ x: 0, y: 100, signals: true, kind: null }, { x: 0, y: 300, signals: true, kind: null }, { x: 0, y: -50, signals: true, kind: null },
      { x: 40, y: 200, signals: true, kind: null }, { x: 0, y: 200, signals: false, kind: null }];
    expect(signalsAhead(pts, 0, 0, 0)).toBe(2);
    expect(signalsAhead(pts, 0, 0, 180)).toBe(1);
  });
  it('reads the speed against the limit and the bar to the crossing', () => {
    expect(speedState(52, 50)).toBe('ok');
    expect(speedState(60, 50)).toBe('over');
    expect(speedState(60, null)).toBe('unknown');
    expect(crossingProgress(null)).toBe(0);
    expect(crossingProgress(75)).toBeCloseTo(0.5, 6);
  });
});
