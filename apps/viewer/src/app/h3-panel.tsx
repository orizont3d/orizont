// The H3 figures section of a point's card: reads when the card opens (a click), says "reading", then the figures, or "not in data".
// The still hexagons for the map go to a small store LocWatch draws from (no animation, so nothing changes under reduced motion).
import { useEffect, useState } from 'react';
import { areaView, pointView } from '../core/h3-view';
import type { LocPlace } from '../core/loc-place';
import type { Lang } from '../core/types';
import { H3Figures } from '../ui/H3Figures';
import { h3Credits, readH3, type H3Result } from './h3-figures-read';

type Hexes = GeoJSON.FeatureCollection | null;
let hexes: Hexes = null;
const subs = new Set<(h: Hexes) => void>();
export const subscribeHexes = (fn: (h: Hexes) => void) => { subs.add(fn); fn(hexes); return () => { subs.delete(fn); }; };
const putHexes = (h: Hexes) => { hexes = h; for (const f of subs) f(h); };

export function H3Panel({ lp, lang }: { lp: LocPlace; lang: Lang }) {
  const [res, setRes] = useState<H3Result | null>(null);
  const key = `${lp.place.id}|${lp.boundary.kind}|${lp.boundary.kind === 'admin' ? lp.boundary.name : ''}`;
  useEffect(() => {
    let live = true;
    setRes(null);
    void readH3(lp).then((r) => { if (live) { setRes(r); putHexes(r.hexes); } });
    return () => { live = false; putHexes(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per point and per boundary
  }, [key]);
  const point = res ? pointView(res.point, lang) : null;
  const area = res?.area ? areaView(res.area.name, res.area.data, lang) : null;
  return <H3Figures lang={lang} loading={!res} point={point} area={area} credits={h3Credits()} />;
}
