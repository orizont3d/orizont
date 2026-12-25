// The one mount point of the adopted features (App.tsx). Without `?f=` it renders nothing and loads nothing: the list
// of tools, the layer reading and every feature folder are separate chunks, fetched only when a known flag is in the URL.
import { Suspense, useSyncExternalStore } from 'react';
import { parseFlags } from './flags';
import { flagAliases, knownFlags } from './registry';
import type { HostProps } from './host-types';
import { privateLazy } from '../core/private-slots';

const HostUi = privateLazy('HostUi');

// Read once per page load: the app rewrites the link as the view moves, and a trip to the start page drops `f`.
// Changed afterwards only by `setEnabledFlags` (a sample of the gallery restoring its tools).
let enabledOnce: string[] | null = null;
const listeners = new Set<() => void>();
export const enabledFlags = (): string[] => (enabledOnce ??= parseFlags(window.location.search, knownFlags, flagAliases));
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Switches the adopted tools to exactly `flags` (unknown names dropped) and writes them in the link's `f`. */
export function setEnabledFlags(flags: readonly string[]): void {
  enabledOnce = parseFlags(`?f=${encodeURIComponent(flags.join(','))}`, knownFlags, flagAliases);
  try {
    const u = new URL(window.location.href);
    if (enabledOnce.length) u.searchParams.set('f', enabledOnce.join(',')); else u.searchParams.delete('f');
    window.history.replaceState(window.history.state, '', u.href.replace(/%2C/g, ','));
  } catch { /* no history (tests): the tools still switch */ }
  listeners.forEach((l) => l());
}

export function AdoptHost(props: Omit<HostProps, 'enabled'>) {
  const enabled = useSyncExternalStore(subscribe, enabledFlags, enabledFlags);
  if (!enabled.length) return null;
  return <Suspense fallback={null}><HostUi {...props} enabled={enabled} /></Suspense>;
}
