// The end card's globe still falls back to the flat card instead of holding the export at frame 0.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { orNull, withTimeout } from './with-timeout';

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('a step of the export bounded in time', () => {
  it('gives the value when it comes in time', async () => {
    await expect(orNull(Promise.resolve(7), 5, 'x')).resolves.toBe(7);
    await expect(withTimeout(Promise.resolve('a'), 5, 'x')).resolves.toBe('a');
  });
  it('falls back (null, a warning) when the still never comes: the clip goes on', async () => {
    const p = orNull(new Promise<number>(() => {}), 25, 'the end card globe still');
    await vi.advanceTimersByTimeAsync(25_001);
    await expect(p).resolves.toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/the end card globe still: the end card globe still in 25 s; the fallback stands in/));
  });
  it('falls back when it fails', async () => {
    await expect(orNull(Promise.reject(new Error('no WebGL')), 25, 'the still')).resolves.toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/no WebGL/));
  });
  it('withTimeout names what it waited for', async () => {
    const p = withTimeout(new Promise(() => {}), 2, 'the end card').catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(2_001);
    expect(await p).toBe('the end card in 2 s');
  });
});
