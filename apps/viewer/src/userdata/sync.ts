// Keeps the map in step with the registry (mount, restyle, show / hide, unmount); again when the base style reloads.
import { useEffect, useRef } from 'react';
import { mountLayer, restyle, setVisible, unmountLayer, type MapLike } from './map-layer';
import type { UserLayer } from './registry';

export type SyncMap = MapLike & { on?: (e: string, f: () => void) => void; off?: (e: string, f: () => void) => void };

export function useLayerSync(map: SyncMap | null, layers: UserLayer[]) {
  const mounted = useRef(new Map<string, UserLayer>());
  useEffect(() => {
    if (!map) return;
    const have = mounted.current;
    for (const [k, old] of have) if (!layers.find((l) => l.id === k)) { unmountLayer(map, old); have.delete(k); }
    for (const l of layers) {
      const prev = have.get(l.id);
      if (!prev) mountLayer(map, l);
      else { if (prev.style !== l.style) restyle(map, l); if (prev.visible !== l.visible) setVisible(map, l, l.visible); }
      have.set(l.id, l);
    }
    const again = () => { for (const l of layers) mountLayer(map, l); };
    map.on?.('style.load', again);
    return () => map.off?.('style.load', again);
  }, [map, layers]);
}
