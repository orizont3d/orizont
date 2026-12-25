// The reader's reduced motion setting (prefers-reduced-motion), live; a value passed in wins (tests, a host toggle).
import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const mq = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null);
const subscribe = (cb: () => void) => { const q = mq(); q?.addEventListener?.('change', cb); return () => q?.removeEventListener?.('change', cb); };
const read = () => !!mq()?.matches;

export function usePrefersReducedMotion(forced?: boolean): boolean {
  const live = useSyncExternalStore(subscribe, read, () => false);
  return forced ?? live;
}
