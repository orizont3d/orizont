// The components' side of core/overlay-bus.ts: an overlay that opens says so, and closes when another one of its
// group opens. `close` may change on every render; the latest one is called.
import { useEffect, useRef } from 'react';
import { announceOpen, onOtherOpen, type OverlayGroup } from '../core/overlay-bus';

export function useExclusive(group: OverlayGroup, id: string, open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  const isOpen = useRef(open);
  isOpen.current = open;
  useEffect(() => { if (open) announceOpen(group, id); }, [group, id, open]);
  useEffect(() => onOtherOpen(group, id, () => { if (isOpen.current) latest.current(); }), [group, id]);
}
