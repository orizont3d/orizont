// The watercolour on the clip's clock, for the Play preview and the export: the step's look found on the clip's
// own timeline (core/watercolour/clip-clock.ts), the view painted once when its painting begins (the map read
// through map/watercolour.ts), then every frame drawn from the clock alone (WatercolourArt.drawFrameAt): the
// export frame by frame, a seek, Play; reduced motion shows the finished painting at once.
import type { Story } from '../core/stories';
import { browserEnv, WatercolourArt } from '../core/watercolour/art';
import { watercolourAt } from '../core/watercolour/clip-clock';
import { prepareWatercolour, readWatercolour, watercolourReady } from '../map/watercolour';

export class WatercolourClip {
  private art: WatercolourArt | null = null;
  private key = '';
  /** When Play began waiting for the view's tiles (read anyway after 4 s, never a blank sheet for good). */
  private waitSince = 0;

  /** Whether the frame at `time` needs the view read first (a painting about to begin): the export waits for the
   *  map's tiles then (its idle), Play reads as soon as they are in. */
  needsRead(clip: Story, time: number, w: number, h: number): boolean {
    const at = watercolourAt(clip.steps, time);
    if (!at || time < at.start - 0.05) return false;
    if (this.keyOf(at, w, h) === this.key) return false;
    prepareWatercolour();
    return true;
  }

  private keyOf(at: NonNullable<ReturnType<typeof watercolourAt>>, w: number, h: number) { return `${at.first}|${w}x${h}|${JSON.stringify(at.look)}`; }

  /** Draws the watercolour of the frame at `time` (seconds on the clip's clock) over `g`, `w` x `h` (painted at
   *  `scale` times that, the screen's pixel ratio); false when the clip has none there (or the view could not be read
   *  yet: `force` reads it anyway, the export after its wait). */
  draw(g: CanvasRenderingContext2D, w: number, h: number, clip: Story, time: number, reducedMotion: boolean, force = false, scale = 1): boolean {
    const at = watercolourAt(clip.steps, time);
    if (!at) { this.dispose(); return false; }
    if (time < at.start - 0.05) return false;
    const key = this.keyOf(at, w * scale, h * scale);
    if (key !== this.key) {
      prepareWatercolour();
      if (!force && !watercolourReady()) {
        if (!this.waitSince) this.waitSince = performance.now();
        if (performance.now() - this.waitSince < 4000) return false;
      }
      this.waitSince = 0;
      const lot = readWatercolour(at.look);
      if (!lot) return false;
      this.dispose();
      this.art = new WatercolourArt(lot, Math.round(w * scale), Math.round(h * scale), at.look, browserEnv());
      this.key = key;
    }
    if (!this.art) return false;
    g.save();
    if (scale !== 1) g.scale(1 / scale, 1 / scale);
    this.art.drawFrameAt(g, reducedMotion ? Infinity : time - at.start);
    g.restore();
    return true;
  }

  dispose() { this.art?.dispose(); this.art = null; this.key = ''; }
}
