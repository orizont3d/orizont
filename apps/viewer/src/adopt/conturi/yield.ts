// WCAG 2.4.11 (focus not obscured) for the side panels that float over the map without blocking it: when the focus
// moves to something of the page that the panel covers entirely (a map control under it), the panel steps aside
// (account.css `.is-yielding`) until the focus comes back into it.
import { useEffect, useState, type RefObject } from 'react';

export interface Box { left: number; top: number; right: number; bottom: number }

/** true when `inner` has an area and lies entirely under `outer`. */
export function covers(outer: Box, inner: Box): boolean {
  if (inner.right <= inner.left || inner.bottom <= inner.top) return false;
  return inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom;
}

export function useYieldToFocus(panel: RefObject<HTMLElement | null>): boolean {
  const [yielding, setYielding] = useState(false);
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const p = panel.current, target = e.target;
      if (!p || !(target instanceof Element)) return;
      if (p.contains(target)) { setYielding(false); return; }
      setYielding(covers(p.getBoundingClientRect(), target.getBoundingClientRect()));
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, [panel]);
  return yielding;
}
