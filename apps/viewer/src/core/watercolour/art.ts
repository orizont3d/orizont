// A watercolour painting of one view and its build-up: the four layers painted once (the engine), then
// any frame drawn from them as a pure function of t, as the demo's drawFrameAt: the paper, then each pass through a
// mask of its timing field (a ragged front from the start point outward, at a quarter of the resolution), the washes
// with a darker wet band just behind their front; a finished pass drawn whole. The same t always draws the same frame,
// whatever came before (a clip frame by frame, a seek, reduced motion = Infinity, the finished painting).
import { compose, drawPaper, frontMask, renderLayers, timeField, Z, type EngineEnv, type Lot, type PreparedEnv, type Scene, type TimeField } from './engine/index.js';
import { buildUpAt, type WatercolourLook } from './look';

type Ctx2D = CanvasRenderingContext2D;

/** The browser's canvases for the engine (document canvases; the blur filter checked once). */
export function browserEnv(): EngineEnv {
  const createCanvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const x = createCanvas(2, 2).getContext('2d');
  if (x) x.filter = 'blur(2px)';
  return { createCanvas, supportsFilter: !!x && x.filter === 'blur(2px)' };
}

export class WatercolourArt {
  readonly scene: Scene;
  readonly W: number;
  readonly H: number;
  private env: PreparedEnv;
  private layers: CanvasImageSource[];
  private fields: TimeField[] | null = null;
  private scratch: { mask: { width: number; height: number; getContext(t: '2d'): unknown }; mctx: Ctx2D; img: ImageData; tmp: { width: number; height: number }; tctx: Ctx2D } | null = null;
  private look: WatercolourLook;
  private engineEnv: EngineEnv;
  /** The sheet the passes go on while the paper is still coming in over the map. */
  private own: { width: number; height: number; getContext(t: '2d'): unknown } | null = null;

  constructor(lot: Lot, W: number, H: number, look: WatercolourLook, env: EngineEnv) {
    const r = renderLayers(lot, W, H, env);
    this.scene = r.scene; this.env = r.env; this.layers = r.layers;
    this.W = W; this.H = H; this.look = look; this.engineEnv = env;
  }

  private setup() {
    if (!this.fields) this.fields = [0, 1, 2, 3].map((p) => timeField(this.scene, p));
    if (!this.scratch) {
      const f0 = this.fields[0];
      const mask = this.engineEnv.createCanvas(f0.w, f0.h);
      const mctx = mask.getContext('2d') as Ctx2D;
      const tmp = this.engineEnv.createCanvas(this.W, this.H);
      this.scratch = { mask, mctx, img: mctx.createImageData(f0.w, f0.h), tmp, tctx: tmp.getContext('2d') as Ctx2D };
    }
    return { fields: this.fields, ...this.scratch };
  }

  /** The finished painting on its paper. */
  drawFinal(g: Ctx2D) { compose(g, this.scene, this.env, this.layers); }

  /** The frame at `t` seconds from the look's start, drawn at (0, 0) in the painting's own size; the paper's opacity
   *  over the map comes from the build-up (core/watercolour/look.ts buildUpAt). */
  drawFrameAt(g: Ctx2D, t: number) {
    const b = buildUpAt(this.look, t);
    if (b.paper <= 0.001) return;
    g.save();
    g.globalAlpha = b.paper;
    if (b.active === -1) { this.drawFinal(g); g.restore(); return; }
    // The paper alone first, then the passes in the demo's order on it, in their own composite operations. The
    // layers go on a canvas of their own when the paper is still coming in, so the multiply reads on paper, not on the map.
    if (b.paper < 1 && !this.own) this.own = this.engineEnv.createCanvas(this.W, this.H);
    const own = b.paper < 1 ? this.own : null;
    const c = own ? (own.getContext('2d') as Ctx2D) : g;
    if (own) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, this.W, this.H); }
    drawPaper(c, this.W, this.H, this.env.paper);
    if (b.progress.some((p) => p > 0)) {
      const { fields, mask, mctx, img, tmp, tctx } = this.setup();
      const through = (pass: number, p: number, op: GlobalCompositeOperation, opts: { rag: number; band?: number }, alpha = 1) => {
        frontMask(fields[pass], p, img, opts);
        mctx.putImageData(img, 0, 0);
        tctx.save();
        tctx.globalCompositeOperation = 'copy';
        tctx.drawImage(this.layers[pass], 0, 0);
        tctx.globalCompositeOperation = 'destination-in';
        tctx.imageSmoothingEnabled = true;
        tctx.drawImage(mask as CanvasImageSource, 0, 0, this.W, this.H);
        tctx.restore();
        c.save();
        c.globalCompositeOperation = op;
        c.globalAlpha = alpha;
        c.drawImage(tmp as CanvasImageSource, 0, 0);
        c.restore();
      };
      for (const z of Z) {
        const p = b.progress[z.pass];
        if (p <= 0) continue;
        if (p >= 1) { c.save(); c.globalCompositeOperation = z.op; c.drawImage(this.layers[z.pass], 0, 0); c.restore(); continue; }
        const e = b.eased[z.pass];
        through(z.pass, e, z.op, { rag: this.look.rag });
        // the wet rim just behind the wash front
        if (z.pass === 2 && this.look.wetBand > 0) through(2, e, 'multiply', { rag: this.look.rag, band: this.look.wetBand }, this.look.wetAlpha);
      }
    }
    if (own) g.drawImage(own as CanvasImageSource, 0, 0);
    g.restore();
  }

  dispose() {
    this.fields = null;
    this.scratch = null;
    this.own = null;
    this.layers = [];
  }
}
