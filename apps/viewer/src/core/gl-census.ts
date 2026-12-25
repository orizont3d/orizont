// In an export (or ?glcensus=1) every
// WebGL context the page makes is counted and named in the console ("webgl: ..."; scripts/clips.mjs prints these), with
// who made it, its size, and when one is lost: whether its canvas is still on the page (a map or a scene already
// removed, harmless) or not. Loaded only then, before anything draws.
type GetContext = (this: HTMLCanvasElement | OffscreenCanvas, kind: string, ...rest: unknown[]) => unknown;

export function glCensus() {
  let n = 0, live = 0;
  const seen = new WeakSet<object>();
  const wrap = (proto: { getContext: GetContext }, what: string) => {
    const orig = proto.getContext;
    proto.getContext = function (this: HTMLCanvasElement | OffscreenCanvas, kind: string, ...rest: unknown[]) {
      const ctx = orig.call(this, kind, ...rest);
      if (ctx && /webgl/.test(kind) && !seen.has(this)) {
        seen.add(this);
        const id = ++n; live++;
        const el = this as HTMLCanvasElement;
        const who = (new Error().stack ?? '').split('\n').slice(2, 6).map((s) => s.trim().replace(/^at /, '').replace(/\?[^:)]*/, '')).join(' < ');
        const name = `#${id} ${what}${el.className ? `.${String(el.className).split(' ')[0]}` : ''} ${this.width}x${this.height}`;
        console.warn(`webgl: context ${name} (${kind}), ${live} live: ${who}`);
        this.addEventListener('webglcontextlost', () => { live--; console.warn(`webgl: context ${name} LOST${what === 'canvas' ? (el.isConnected ? ' (its canvas still on the page)' : ' (its canvas already removed)') : ''}, ${live} live`); });
      }
      return ctx;
    } as GetContext;
  };
  wrap(HTMLCanvasElement.prototype as unknown as { getContext: GetContext }, 'canvas');
  if (typeof OffscreenCanvas !== 'undefined') wrap(OffscreenCanvas.prototype as unknown as { getContext: GetContext }, 'offscreen');
}
