// The free reader runs here, off the page: a hostile file can hang or exhaust this thread, never the map. No network, no
// DOM. The content hash is taken here too, so the page never holds a second copy of the file's bytes.
import { ingest } from '@orizont3d/core/userdata/ingest';
import { sha256Hex } from '@orizont3d/core/userdata/source';
import type { IngestOptions } from '@orizont3d/core/userdata/types';

self.onmessage = async (e: MessageEvent<{ id: number; buf: ArrayBuffer; name: string; opts: IngestOptions }>) => {
  const { id, buf, name, opts } = e.data;
  const hash = await sha256Hex(buf);
  (self as unknown as Worker).postMessage({ id, result: ingest(buf, name, opts), hash });
};
