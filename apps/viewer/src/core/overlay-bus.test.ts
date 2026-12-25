import { describe, expect, it, vi } from 'vitest';
import { announceOpen, onOtherOpen, OVERLAY_EVENT } from './overlay-bus';

describe('the overlay bus', () => {
  it('another member of the group opening closes this one; its own opening and another group do not', () => {
    const bus = new EventTarget();
    const close = vi.fn();
    const stop = onOtherOpen('bar', 'share', close, bus);
    announceOpen('bar', 'share', bus);
    expect(close).not.toHaveBeenCalled();
    announceOpen('end', 'start-card', bus);
    expect(close).not.toHaveBeenCalled();
    announceOpen('bar', 'more', bus);
    expect(close).toHaveBeenCalledTimes(1);
    stop();
    announceOpen('bar', 'account', bus);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('is a plain DOM event, so a part apart from the app can take part with the same two lines', () => {
    const bus = new EventTarget();
    const seen: unknown[] = [];
    bus.addEventListener(OVERLAY_EVENT, (e) => seen.push((e as CustomEvent).detail));
    announceOpen('end', 'account-panel', bus);
    expect(seen).toEqual([{ group: 'end', id: 'account-panel' }]);
  });
  it('without a target (no window) it does nothing and does not throw', () => {
    expect(() => announceOpen('bar', 'x', undefined)).not.toThrow();
    expect(() => onOtherOpen('bar', 'x', () => {}, undefined)()).not.toThrow();
  });
});
