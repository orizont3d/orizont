// An orphaned ease frame (its ease stopped inside another frame) does nothing instead of throwing.
import { describe, expect, it } from 'vitest';
import { guardEaseFrames } from './ease-guard';

describe('the ease frame guard', () => {
  it('runs a live ease\'s frame, skips one whose ease is gone, once per camera', () => {
    const calls: number[] = [];
    const cam: Record<string, unknown> = {};
    cam._onEaseFrame = (k: number) => calls.push(k);
    cam._renderFrameCallback = () => (cam._onEaseFrame as (k: number) => void)(0.5);
    const map = { _camera: cam };
    guardEaseFrames(map as never);
    guardEaseFrames(map as never);
    (cam._renderFrameCallback as () => void)();
    expect(calls).toEqual([0.5]);
    delete cam._onEaseFrame;
    expect(() => (cam._renderFrameCallback as () => void)()).not.toThrow();
    expect(calls).toEqual([0.5]);
  });
});
