import { useMemo, useState } from 'react';
import { splatSpec, tilesSpecFromQuery } from '../three/gpu/layer-spec';
import { dataUrl } from '@orizont3d/data/data';
import { splatAllowed, splatFromQuery } from '../core/splats';
import type { Place } from '../core/types';
import { GPU_FLAGS } from './link-flags';


/** The 3D captures on the map: the place's published ones, one from the link, and the layers of the GPU overlay. */
export function useSplatLayers(place: Place) {
  // Monuments in 3D on the map: the place's published captures (public domain or permission), and a capture from a
  // web address in the link, to try it before publishing.
  const [linkSplat] = useState(() => splatFromQuery(window.location.search));
  const mapSplats = useMemo(() => {
    // eslint-disable-next-line react/purity -- today's date, read when the layers are listed
    const now = new Date();
    const own = (place.splats ?? []).filter((e) => splatAllowed({ authorDied: e.work?.authorDied, permission: e.permission }, now));
    return linkSplat ? [...own, linkSplat] : own;
  }, [place, linkSplat]);
  // The overlay's layers asked for in the link (none without a flag).
  const gpuLayers = useMemo(() => {
    const out: import('../core/private-slot-types').HostLayer[] = [];
    if (GPU_FLAGS.splatGpu) for (const e of mapSplats) out.push({ spec: splatSpec(e, dataUrl(e.url)) });
    const t = GPU_FLAGS.tiles3d ? tilesSpecFromQuery(window.location.search) : null;
    if (t) out.push({ spec: t });
    return out;
  }, [mapSplats]);
  return { mapSplats, gpuLayers };
}
