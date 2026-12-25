import { useCallback, useReducer, useState } from 'react';
import { type OdModule } from '../core/module';
import { contextReducer, initialContext } from '../core/context-recovery';
import { type LoadItem, type LoadStatus } from '../ui/Loading';
import type { Lang } from '../core/types';


/** The map's health: the loading list (one line per active module, from the map's source events) and the WebGL
 *  context (lost shows a notice; given back, the map is mounted again: core/context-recovery.ts). */
export function useMapLoading(active: OdModule[], lang: Lang) {
  // Loading as a list of systems: one line per active module, from the map's source events. The context lost
  // shows the notice; given back, the map is mounted again (core/context-recovery.ts).
  const [gl, sendGl] = useReducer(contextReducer, initialContext);
  const lost = gl.lost;
  const [loadStatus, setLoadStatus] = useState<Record<string, LoadStatus>>({});
  const onLoading = useCallback((status: Record<string, LoadStatus>) => {
    setLoadStatus((prev) => (JSON.stringify(prev) === JSON.stringify(status) ? prev : status));
  }, []);
  const loadItems: LoadItem[] = active.map((m) => ({ id: m.id, label: m.title[lang], status: loadStatus[m.requires[0]] ?? 'queued' }));
  return { gl, sendGl, lost, onLoading, loadItems };
}
