// The walked trail's progress pushed on every clip frame (ui/ClipPreview.tsx, ui/VideoExport.tsx,
// core/video-timeline/trail-progress-at.ts) to the 3D trails layer, which lights the walked part and marks start and
// end.
import type { TrailProgress } from '../core/video-timeline/trail-progress-at';

type Sink = (p: TrailProgress | null) => void;
const sinks = new Set<Sink>();
let last: TrailProgress | null = null;
export function onTrailProgress(s: Sink): () => void { sinks.add(s); s(last); return () => { sinks.delete(s); }; }
export function pushTrailProgress(p: TrailProgress | null) {
  if (p === last || (p && last && p.line === last.line && Math.abs(p.metres - last.metres) < 0.5)) return;
  last = p;
  for (const s of sinks) s(p);
}
