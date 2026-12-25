// The dissolve into a step on the frame as the viewer sees it (the live map under the clip's overlay canvas). The
// map's last drawn frame is copied in its render event (the WebGL buffer is valid there) and the overlay at the end
// of each frame; at a dissolving step's first frame, before its camera moves, both are frozen as the old frame and
// drawn over the new one with the clip clock's opacity (core/step-entry.ts dissolveAt), inside the clip's frame.
// Nothing is copied for a clip without dissolves.
import type { Map as MLMap } from 'maplibre-gl';

type Ctx = CanvasRenderingContext2D;

const copyOf = (src: HTMLCanvasElement | OffscreenCanvas, into: OffscreenCanvas | null) => {
  if (!src.width || !src.height) return into;
  const c = into && into.width === src.width && into.height === src.height ? into : new OffscreenCanvas(src.width, src.height);
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0);
  return c;
};

export class PlayDissolve {
  private map: MLMap | null = null;
  private onRender: (() => void) | null = null;
  private mapShot: OffscreenCanvas | null = null;
  private overlayShot: OffscreenCanvas | null = null;
  private held: { map: OffscreenCanvas | null; overlay: OffscreenCanvas | null } | null = null;
  private heldStep = -1;
  private frozen = false;

  /** The step is changing: keep the map's frame as it is now. */
  freeze() { this.frozen = true; }

  /** Copies the map's frame on each of its renders (once per map). */
  attach(map: MLMap) {
    if (this.map === map) return;
    this.detach();
    this.map = map;
    this.onRender = () => { if (!this.frozen) this.mapShot = copyOf(map.getCanvas(), this.mapShot); };
    map.on('render', this.onRender);
  }

  detach() {
    this.release();
    this.held = null; this.heldStep = -1; this.frozen = false;
  }

  /** Stops listening and keeps the frames: the preview's loop restarting (its effect re-run) at a step change. */
  release() {
    if (this.map && this.onRender) this.map.off('render', this.onRender);
    this.map = null; this.onRender = null;
  }

  /** Before the frame's camera moves: at a dissolving step's first frame (`k` > 0, a step not yet frozen) the map and the
   *  overlay as last shown become the old frame; once the dissolve is over it is let go. */
  begin(k: number, step: number) {
    if (k <= 0) { this.held = null; this.heldStep = -1; this.frozen = false; return; }
    if (this.heldStep === step) return;
    this.heldStep = step;
    this.frozen = false;
    this.held = { map: this.mapShot ? copyOf(this.mapShot, null) : null, overlay: this.overlayShot ? copyOf(this.overlayShot, null) : null };
  }

  /** After the frame's overlay is drawn (inside the clip frame's clip): the old frame over it at `k`, else the overlay
   *  kept for the next dissolve. `el` the overlay canvas, `mapBox` the map's container (both on screen). */
  end(g: Ctx, el: HTMLCanvasElement, mapBox: HTMLElement | null, k: number) {
    if (k > 0 && this.held) {
      const cr = el.getBoundingClientRect(), px = el.width / Math.max(1, cr.width);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = k;
      if (this.held.map && mapBox) {
        const mr = mapBox.getBoundingClientRect();
        g.drawImage(this.held.map, (mr.left - cr.left) * px, (mr.top - cr.top) * px, mr.width * px, mr.height * px);
      }
      if (this.held.overlay) g.drawImage(this.held.overlay, 0, 0);
      g.restore();
      return;
    }
    this.overlayShot = copyOf(el, this.overlayShot);
  }
}

// One for the page. The preview is mounted again right after a step change (its parent's re-render), and a
// dissolve kept per mount lost the old frame it had just frozen: the new mount froze the new look instead.
let shared: PlayDissolve | null = null;
export const playDissolve = () => (shared ??= new PlayDissolve());
