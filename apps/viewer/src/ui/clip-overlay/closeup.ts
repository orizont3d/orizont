// The close-up over the map in a clip frame, for Play and the export alike. The scene (three/closeup-stones.ts,
// its own chunk and its own renderer) is drawn from the clip's camera and clock and laid over the frame with the
// hand-over's share (closeupShare, by the clip's zoom): nothing here keeps time.
import type { Story } from '../../core/stories';
import { places } from '../../core/config';
import { closeupOfStory, closeupPose, closeupShare, pavingOriginNow, settPhase } from '../../core/closeup';
import { closeupLight } from '../../core/closeup-light';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface CloseupFrame { /** The zoom on the map that draws this frame (Play: the clip's plus its offset). */ zoom?: number; /** The map's height when the frame is a part of it, and the frame centre's place from the map's (px). */ mapH?: number; offset?: [number, number]; dpr?: number }

/** The story's close-up drawer, or null for a story without one. */
export function closeupDrawer(story: Story) {
  const c = closeupOfStory(story), place = places[story.place];
  if (!c || !place) return null;
  let scene: import('../../three/closeup-stones').CloseupStones | null = null, loading: Promise<void> | null = null, run = 0;
  const load = () => (loading ??= ((id) => import('../../three/closeup-stones').then((m) => { if (id === run && !scene) scene = new m.CloseupStones(c.look); }).catch(() => { /* no WebGL for it: the map stays */ }))(run));
  return {
    /** Resolved once the scene can draw (the export waits for it before its first frame). */
    ready: () => load(),
    share: (cam: readonly number[] | undefined) => closeupShare(cam, c),
    /** Lays the close-up over the frame (0, 0, w, h of `g`) for this camera and clock; gives back its share. */
    draw(g: Ctx, w: number, h: number, cam: readonly number[], clock: string | undefined, frame: CloseupFrame = {}): number {
      const a = closeupShare(cam, c);
      if (a <= 0) return 0;
      if (!scene) { void load(); return 0; }
      const canvas = scene.render(closeupPose(cam, c.anchor, { w, h, zoom: frame.zoom, mapH: frame.mapH, offset: frame.offset }), closeupLight(place, clock), settPhase(c.anchor, pavingOriginNow()), w, h, frame.dpr ?? 1);
      g.save(); g.globalAlpha = a; g.drawImage(canvas, 0, 0, w, h); g.restore();
      return a;
    },
    dispose() { run++; loading = null; scene?.dispose(); scene = null; },
  };
}
