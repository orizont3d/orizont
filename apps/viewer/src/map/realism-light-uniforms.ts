// The realism light's shared uniforms (three/realism-light-glsl.ts rlShared) reached without importing three.js. That
// module hands its accessor over here when it is evaluated, by the first Three layer that needs it or by the load
// below: from then on every write is immediate, as before. A write asked before that is kept (the last one per map)
// and done the moment the module arrives, before the next frame is drawn, so no Three layer ever draws with a light
// the map no longer has.
import type { RlUniforms } from '../three/realism-light-glsl';

type Write = (u: RlUniforms) => void;
let shared: ((map: object) => RlUniforms) | null = null;
const pending = new Map<object, Write>();

/** Called once by three/realism-light-glsl.ts as it loads. */
export function registerRlShared(fn: (map: object) => RlUniforms): void {
  shared = fn;
  for (const [map, write] of pending) { write(fn(map)); (map as { triggerRepaint?: () => void }).triggerRepaint?.(); }
  pending.clear();
}

/** Writes into the map's shared uniforms now, or as soon as three.js is there. */
export function withRl(map: object, write: Write): void {
  if (shared) { write(shared(map)); return; }
  pending.set(map, write);
  void import('../three/realism-light-glsl').catch(() => { /* the layers that read it would not load either */ });
}
