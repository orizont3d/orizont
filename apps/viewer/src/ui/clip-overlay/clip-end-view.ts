// The map's side of a clip's opening and ending: the camera's flight from and to the globe, the globe's look, the
// stars behind it, the country's outline, and the reader's own view given back after. One copy for the Video
// (ui/ClipPreview.tsx, on its clock) and Story (packages/story-scene story-overlay.ts, on the scroll).
import type { Map as MLMap } from 'maplibre-gl';
import type { Story } from '../../core/stories';
import type { Lang } from '../../core/types';
import { endingEaseOf, globeZoom, type EndingMode } from '../../core/ending';
import { endsOnCut } from '../../core/story-ending';
import { OPENING, openingEndT, openingSeconds, openingSlope, opensOnGlobe } from '../../core/globe-opening';
import { descentAt, descentOf } from '../../core/descent-fade';
import { drawsBorder } from '../../core/country-border';
import { cameraAt } from '../../core/video-timeline/camera-at';
import type { Format } from '../../core/series-cards';
import { flyOutLook, restoreFlyOut, setFlyOutGrounded, spaceAtmosphere } from '../../map/fly-out-look';
import { clearCountryBorder, setCountryBorder } from '../../map/country-border';
import { whenStyleReady } from '../../map/style-ready';
import type { prepareClipEnd } from './prepare-clip-end';

export type ClipEnd = Awaited<ReturnType<typeof prepareClipEnd>>;
/** The clip's frame: its size and its place in the canvas `el` (CSS px); `own`: the map holds the frame alone;
 *  `offset`: the zoom added to the clip's camera; `wide`: the sky goes on past the frame's left edge (Story, whose frame
 *  starts right of the page's panel). */
export interface EndFrame { el: Element; x: number; y: number; w: number; h: number; own: boolean; offset: number; format: Format; wide?: boolean }
type Pad = ReturnType<MLMap['getPadding']>;

export const endingModeOf = (story: Story, reduced: boolean): EndingMode => (reduced ? 'still' : endsOnCut(story) ? 'cut' : 'fly');

const inMap = (m: MLMap, f: EndFrame) => { const c = f.el.getBoundingClientRect(), r = m.getContainer().getBoundingClientRect(); return { x: c.left + f.x - r.left, y: c.top + f.y - r.top, w: r.width, h: r.height }; };

export class ClipEndView {
  // The ending's fly-out turns the globe projection on; the view's own comes back when it is left.
  private was: { projection: ReturnType<MLMap['getProjection']>; padding: Pad; minZoom: number; terrain: ReturnType<MLMap['getTerrain']> } | null = null;
  private opened: { minZoom: number; padding: Pad } | null = null;
  // The layers hidden below FLYOUT_BARE_Z (map/fly-out-look.ts), back with the view.
  private flyHidden = new Map<string, string>();
  private openHidden = new Map<string, string>();
  private openSky: string | null = null;
  private stars = false;
  private landed = false;
  private beside: HTMLElement | null = null;

  /** The ending's map at `t` seconds into it, flown out from the clip's last view `last`. */
  ending(m: MLMap, end: ClipEnd, t: number, mode: EndingMode, last: readonly number[], f: EndFrame, story: Story, lang: Lang) {
    if (mode !== 'fly') return;
    const ph = end.at(t, mode);
    if (!this.was) {
      const was = this.was = { projection: m.getProjection() ?? { type: 'mercator' }, padding: m.getPadding(), minZoom: m.getMinZoom(), terrain: m.getTerrain() };
      if (was.projection.type !== 'globe') whenStyleReady(m, () => m.setProjection({ type: 'globe' }));
      // The relief's terrain off for the move (unseen at the globe's scale; with it MapLibre moves the globe's centre).
      if (was.terrain) m.setTerrain(null);
      // A small window lands under zoom 0 (the globe as wide as the end card's).
      m.setMinZoom(-2);
    }
    // The frame's place on the map's container, so the map's globe and the star backdrop (the end card's still) stand
    // where the end card's globe does.
    const r = inMap(m, f), fx = f.own ? 0 : r.x, fy = f.own ? 0 : r.y;
    const fly = end.fly([last[0], last[1], last[2] + f.offset, last[3], last[4]], Math.min(t, end.flyFor(mode)), f.own ? f.h : r.h, fy, f.own ? undefined : { frameX: fx, canvasW: r.w }, this.was.padding);
    // The landing is set once whatever the frame rate (a slow frame can skip the cross-fade's half second).
    if (ph.fly !== null || !this.landed) { m.jumpTo({ center: [fly.cam[0], fly.cam[1]], zoom: fly.cam[2], bearing: fly.cam[3], pitch: fly.cam[4], padding: fly.pad }); setFlyOutGrounded(m, drawsBorder(story)); flyOutLook(m, this.flyHidden); }
    // The country's outline over the map's globe, gone before the hand-over.
    setCountryBorder(m, end.border(t, mode), lang);
    // The map dissolves under the end card's globe disc as it fades in (mapAlpha).
    m.getCanvas().style.opacity = String(end.mapAlpha(t, mode, m.getZoom()));
    // The star sky behind the map's globe (its space transparent below zoom 8), the frame's own scale.
    if (!this.stars) { this.stars = true; void end.backdropUrl().then((url: string | null) => { if (url && this.was) { this.sky(m, url, `${f.w}px ${f.h}px`, `${fx}px ${fy}px`); this.skyBeside(m, url, f, fx, fy); } }); }
    this.landed = ph.fly === null;
  }

  /** The opening from the globe at the clip's `time`, the ending's fly-out backwards on the ending's own code: its time
   *  in the ending, null when the clip's own camera leads (`cam` puts it on the map). */
  opening(m: MLMap, end: ClipEnd | null, time: number, clip: Story, story: Story, step: number, f: EndFrame, o: { still: boolean; cover?: boolean }, cam: () => void): number | null {
    const c0 = clip.steps[0].cam;
    const t = end && opensOnGlobe(story) && !o.still && !o.cover ? openingEndT(time, end.flyFor('fly'), endingEaseOf(story), openingSlope((cameraAt(clip, openingSeconds() + 0.1)[2] - cameraAt(clip, openingSeconds())[2]) / 0.1, globeZoom((f.format === '9x16' ? f.w * 0.46 : f.h * 0.34) / 2, f.h, c0[1]) /* the end card's globe (end-card-draw endGlobePx), not imported: its own chunk */, c0[2])) : null;
    if (t !== null && end) {
      // the step's projection is dropped by a theme's style reload: the globe is asked for again
      if (m.getProjection()?.type !== 'globe') whenStyleReady(m, () => { if (m.getProjection()?.type !== 'globe') m.setProjection({ type: 'globe' }); });
      if (!this.opened) { this.opened = { minZoom: m.getMinZoom(), padding: m.getPadding() }; m.setMinZoom(-2); }
      const r = inMap(m, f);
      const fly = end.fly([c0[0], c0[1], c0[2] + f.offset, c0[3], c0[4]], t, f.own ? f.h : r.h, f.own ? 0 : r.y, f.own ? undefined : { frameX: r.x, canvasW: r.w }, this.opened.padding);
      m.jumpTo({ center: [fly.cam[0], fly.cam[1]], zoom: fly.cam[2], bearing: fly.cam[3], pitch: fly.cam[4], padding: fly.pad });
      m.getCanvas().style.opacity = String(end.mapAlpha(t, 'fly', m.getZoom()));
    } else { this.closeOpening(m); cam(); }
    // On the globe projection the map's space is transparent and the still's stars stand behind it, laid on the first
    // frame's globe. A clip that asks (`clip.descent`) keeps the same star sky on its globe steps, and the stars and a
    // thin atmosphere on the limb leave by the zoom, not at once at the bare zoom.
    const descent = descentOf(story);
    if (end && (opensOnGlobe(story) || descent)) {
      const z = m.getZoom() - f.offset;
      if (clip.steps[step]?.projection === 'globe' && !o.still && z < OPENING.bareBelow) {
        flyOutLook(m, this.openHidden);
        const dn = descent ? descentAt(z, descent) : null;
        if (dn && m.getProjection()?.type !== 'globe') whenStyleReady(m, () => { if (m.getProjection()?.type !== 'globe') m.setProjection({ type: 'globe' }); });
        if (dn) spaceAtmosphere(m, dn.atmosphere);
        const r = inMap(m, f), key = `${r.x},${r.y},${f.w},${f.h},${dn?.veil ?? ''}`;
        if (this.openSky !== key) { this.openSky = key; void end.backdropUrl().then((url: string | null) => { if (!url || this.openSky !== key) return; m.getContainer().style.backgroundColor = '#03060c'; this.sky(m, url, `${f.w}px ${f.h}px`, `${r.x}px ${r.y}px`, dn ? `linear-gradient(${dn.veil}, ${dn.veil}), ` : ''); this.skyBeside(m, url, f, r.x, r.y); }); }
      } else if (this.openSky !== null) { this.openSky = null; restoreFlyOut(m, this.openHidden); m.getContainer().style.backgroundImage = ''; m.getContainer().style.backgroundColor = ''; this.dropBeside(); }
    }
    return t;
  }

  /** A step's own effects may bring its relief or its projection back once the ending has begun (Story jumping to it):
   *  the ending keeps its flat globe, and gives the relief back after. */
  flat(m: MLMap) {
    const t = this.was && m.getTerrain();
    if (t) { this.was!.terrain = t; m.setTerrain(null); }
    if (this.was && m.getProjection()?.type !== 'globe') whenStyleReady(m, () => { if (this.was) m.setProjection({ type: 'globe' }); });
  }

  /** The view as it was before the opening or the ending. */
  restore(m: MLMap | null | undefined) {
    const was = this.was;
    this.was = null; this.stars = false; this.landed = false;
    if (!m) return;
    const box = m.getContainer().style;
    restoreFlyOut(m, this.openHidden); this.openSky = null; box.backgroundColor = '';
    this.closeOpening(m);
    restoreFlyOut(m, this.flyHidden); clearCountryBorder(m); box.backgroundImage = ''; this.dropBeside(); m.getCanvas().style.opacity = '';
    if (was) whenStyleReady(m, () => { m.setProjection(was.projection); m.setPadding(was.padding); m.setMinZoom(was.minZoom); if (was.terrain) m.setTerrain(was.terrain); });
  }

  private closeOpening(m: MLMap) {
    if (!this.opened) return;
    m.setPadding(this.opened.padding); m.setMinZoom(this.opened.minZoom); m.getCanvas().style.opacity = ''; this.opened = null;
  }
  private sky(m: MLMap, url: string, size: string, at: string, over = '') {
    const s = m.getContainer().style;
    s.backgroundImage = `${over}url(${url})`; s.backgroundRepeat = 'no-repeat'; s.backgroundSize = size; s.backgroundPosition = at;
  }
  /** The sky left of the frame, behind the map: the picture's own left part mirrored, so its stars meet at the edge. */
  private skyBeside(m: MLMap, url: string, f: EndFrame, x: number, y: number) {
    this.dropBeside();
    if (!f.wide || x < 1) return;
    const d = this.beside = document.createElement('div');
    d.className = 'story-sky-beside'; d.setAttribute('aria-hidden', 'true');
    Object.assign(d.style, { position: 'absolute', left: '0', top: `${y}px`, width: `${x}px`, height: `${f.h}px`, pointerEvents: 'none', transform: 'scaleX(-1)', background: `url(${url}) 0 0 / ${f.w}px ${f.h}px no-repeat` });
    m.getContainer().prepend(d);
  }
  private dropBeside() { this.beside?.remove(); this.beside = null; }
}
