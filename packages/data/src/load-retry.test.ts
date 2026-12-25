import { describe, expect, it, vi } from 'vitest';
import { withRetry } from './load-retry';

const noWait = () => Promise.resolve();

describe('withRetry', () => {
  it('returns at once when the first try works, without waiting', async () => {
    const wait = vi.fn(noWait);
    expect(await withRetry(() => Promise.resolve(7), { wait })).toBe(7);
    expect(wait).not.toHaveBeenCalled();
  });
  it('tries again after a failure and returns the first success', async () => {
    let n = 0;
    const load = () => (++n < 3 ? Promise.reject(new Error('chunk')) : Promise.resolve('ok'));
    const waits: number[] = [];
    expect(await withRetry(load, { baseMs: 100, wait: (ms) => { waits.push(ms); return Promise.resolve(); } })).toBe('ok');
    expect(n).toBe(3);
    expect(waits).toEqual([100, 200]);
  });
  it('rejects with the last error after every try failed (the boundary says what stopped)', async () => {
    let n = 0;
    await expect(withRetry(() => Promise.reject(new Error(`try ${++n}`)), { tries: 2, wait: noWait })).rejects.toThrow('try 2');
    expect(n).toBe(2);
  });
  it('always tries at least once', async () => {
    let n = 0;
    await expect(withRetry(() => { n++; return Promise.reject(new Error('x')); }, { tries: 0, wait: noWait })).rejects.toThrow('x');
    expect(n).toBe(1);
  });
});
