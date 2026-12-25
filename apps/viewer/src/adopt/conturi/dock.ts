// The containing block of the account side panels (AccountMenu), in its own file so the menu file only exports a
// component (fast refresh).
import type { CSSProperties } from 'react';

// The panel's containing block: under the topbar, at the right edge, the height of the window below it. The dock gives
// the panel a real box to size against (a 0-wide dock collapsed it to a sliver); it lets clicks through to the map and
// only the panel inside takes them.
export const DOCK: CSSProperties = { position: 'fixed', top: 56, right: 0, bottom: 0, width: 'min(444px, 100vw)', zIndex: 1000, pointerEvents: 'none' };
export const DOCK_INNER: CSSProperties = { pointerEvents: 'auto' };
