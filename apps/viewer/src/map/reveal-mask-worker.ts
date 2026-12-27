// The visible area drawn into its mask off the main
// thread (core/reveal-mask.ts); the arrays go back as transferred buffers.
import { maskArrays, pxOf, type MaskJob } from '@orizont3d/viewer/core/reveal-mask';

self.onmessage = (e: MessageEvent<MaskJob & { id: number }>) => {
  const { id, ...job } = e.data;
  try {
    const canvas = new OffscreenCanvas(job.side, job.side), g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    for (const poly of job.polys) {
      g.beginPath();
      for (const ring of poly) ring.forEach(([a, b], k) => { const [px, py] = pxOf(job, a, b); if (k) g.lineTo(px, py); else g.moveTo(px, py); });
      g.fill('evenodd');
    }
    const out = maskArrays(job, g.getImageData(0, 0, job.side, job.side).data);
    (self as unknown as Worker).postMessage({ id, ok: true, ...out }, [out.inside.buffer, out.km.buffer, out.deg.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
