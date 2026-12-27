import { growArrays, transferables, type Detail, type GrownArrays } from '@orizont3d/viewer/three/trees/grow';

self.onmessage = (e: MessageEvent<{ name: string; seed: number; detail?: Detail }[]>) => {
  try {
    const out: GrownArrays[] = e.data.map((v) => growArrays(v.name, v.seed, v.detail));
    (self as unknown as Worker).postMessage({ out }, out.flatMap(transferables));
  } catch (err) {
    (self as unknown as Worker).postMessage({ error: String(err) });
  }
};
