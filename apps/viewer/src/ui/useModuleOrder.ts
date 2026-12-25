// The viewer's drawing order of the active modules, with `?f=editor-harta`: the shared layer store mirrors the active
// modules (adapter `fromModule`), a move is a command, the order goes to the link as `lo=` (top first) and to the
// MapLibre map (core/layers/order.ts applyModuleOrder: the basemap and its labels keep their place). Without the flag
// the hook does nothing and the map is drawn as before.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { LayerStore } from '@orizont3d/core/layers/store';
import { viewerBus } from '@orizont3d/core/commands/shared';
import { fromModule } from '../core/layers/adapters';
import { applyModuleOrder, decodeOrder, encodeOrder, orderedIds } from '@orizont3d/core/layers/order';

export interface ModuleOrder { ids: string[]; move: (id: string, dir: -1 | 1) => void; moveToIndex: (id: string, index: number) => void }

interface ModLike { id: string; title: Record<string, string>; requires: string[] }

export function useModuleOrder(on: boolean, active: readonly string[], available: readonly ModLike[], placeId: string, lang: string, map: MLMap | null): ModuleOrder | null {
  // on the viewer's ONE bus: a move shows in the same History as Tune and the camera path, and Ctrl+Z undoes it
  const store = useMemo(() => new LayerStore(viewerBus()), []);
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  // the link's order first (once), then the active list as it changes
  useEffect(() => {
    if (!on) return;
    const saved = decodeOrder(new URLSearchParams(location.search).get('lo'), active);
    const ids = orderedIds(active, saved.length ? saved : snap.layers.map((l) => l.id));
    store.sync(ids, (id) => fromModule(available.find((m) => m.id === id) ?? { id, title: { en: id } }, lang));
  }, [on, active.join(','), available, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = snap.layers.map((l) => l.id);
  useEffect(() => {
    if (!on) return;
    try { const u = new URL(location.href); if (ids.length > 1) u.searchParams.set('lo', encodeOrder(ids)); else u.searchParams.delete('lo'); history.replaceState(history.state, '', u); } catch { /* no history */ }
    if (!map) return;
    const sources = Object.fromEntries(available.map((m) => [m.id, `${placeId}/${m.requires[0]}`]));
    const apply = () => { try { applyModuleOrder(map, sources, ids); } catch { /* the style is changing; the next idle applies it */ } };
    apply();
    map.on('styledata', apply);
    return () => { map.off('styledata', apply); };
  }, [on, map, ids.join(','), placeId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  return { ids, move: (id, dir) => store.move(id, dir), moveToIndex: (id, i) => store.moveToIndex(id, i) };
}
